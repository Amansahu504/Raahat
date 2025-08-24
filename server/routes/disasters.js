const express = require("express");
const { PrismaClient } = require("@prisma/client");
const { protect, authorize } = require("../middleware/auth");
const { body, validationResult, query } = require("express-validator");
const aiService = require("../services/aiService");

const router = express.Router();
const prisma = new PrismaClient();

// @route   POST /api/disaster
// @desc    Create a new disaster event with AI-powered satellite data analysis (ADMIN role)
// @access  Private (Admin/Department only)
router.post(
  "/",
  protect,
  authorize("ADMIN", "DEPARTMENT", "SUPER_ADMIN"),
  [
    body("eventName")
      .isLength({ min: 3, max: 100 })
      .withMessage("Event name must be between 3 and 100 characters"),
    body("disasterType")
      .isIn(["FLOOD", "FIRE", "EARTHQUAKE", "CYCLONE"])
      .withMessage("Invalid disaster type"),
    body("satelliteData")
      .isObject()
      .withMessage("Satellite data must be an object"),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.array(),
        });
      }

      const { eventName, disasterType, satelliteData } = req.body;

      console.log("Calling AI service for disaster area analysis...");

      // Call AI service to analyze satellite data and get affected area polygon
      const geoJsonPolygon = await aiService.analyzeDisasterArea(
        eventName,
        disasterType,
        satelliteData
      );

      console.log(`AI Disaster Analysis result:`, geoJsonPolygon);

      if (
        !geoJsonPolygon.coordinates ||
        !Array.isArray(geoJsonPolygon.coordinates[0])
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid polygon coordinates from AI analysis",
        });
      }

      // Use raw Prisma query to insert DisasterEvent with PostGIS geometry
      await prisma.$executeRaw`
        INSERT INTO disaster_events ("eventName", "disasterType", "affectedArea", "isActive", "createdAt", "updatedAt")
        VALUES (
          ${eventName},
          ${disasterType}::"DisasterType",
          ST_GeomFromGeoJSON(${JSON.stringify(geoJsonPolygon)}),
          true,
          NOW(),
          NOW()
        )
      `;

      // Get the created disaster with its ID
      const createdDisaster = await prisma.$queryRaw`
        SELECT id, "eventName", "disasterType", "isActive", "createdAt",
               ST_AsGeoJSON("affectedArea") as "affectedAreaGeoJSON"
        FROM disaster_events 
        WHERE "eventName" = ${eventName} AND "disasterType" = ${disasterType}::"DisasterType"
        ORDER BY "createdAt" DESC 
        LIMIT 1
      `;

      res.status(201).json({
        success: true,
        message: "Disaster event created successfully with AI analysis",
        data: {
          disaster: {
            ...createdDisaster[0],
            affectedArea: JSON.parse(createdDisaster[0].affectedAreaGeoJSON),
          },
          aiAnalysis: {
            source: "AI Service",
            inputSatelliteData: satelliteData,
            processedPolygon: geoJsonPolygon,
          },
        },
      });
    } catch (error) {
      console.error("Create disaster error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to create disaster event",
        error:
          process.env.NODE_ENV === "development"
            ? error.message
            : "Internal server error",
      });
    }
  }
);

// @route   GET /api/disasters
// @desc    Get disaster events with optional geospatial filtering
// @access  Public (with rate limiting)
router.get(
  "/",
  [
    query("page")
      .optional()
      .isInt({ min: 1 })
      .withMessage("Page must be a positive integer"),
    query("limit")
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage("Limit must be between 1 and 100"),
    query("active")
      .optional()
      .isBoolean()
      .withMessage("Active must be a boolean"),
    query("type")
      .optional()
      .isIn(["FLOOD", "FIRE", "EARTHQUAKE", "CYCLONE"])
      .withMessage("Invalid disaster type"),
    query("latitude")
      .optional()
      .isFloat({ min: -90, max: 90 })
      .withMessage("Invalid latitude"),
    query("longitude")
      .optional()
      .isFloat({ min: -180, max: 180 })
      .withMessage("Invalid longitude"),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.array(),
        });
      }

      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;
      const { active = true, type, latitude, longitude } = req.query;

      let whereClause = `WHERE "isActive" = ${active}`;
      let params = [];

      if (type) {
        whereClause += ` AND "disasterType" = $${params.length + 1}`;
        params.push(type);
      }

      // Point-in-polygon query if coordinates are provided
      if (latitude && longitude) {
        whereClause += ` AND ST_Contains("affectedArea", ST_SetSRID(ST_MakePoint($${
          params.length + 1
        }, $${params.length + 2}), 4326))`;
        params.push(parseFloat(longitude), parseFloat(latitude));
      }

      // Use $queryRawUnsafe for dynamic WHERE clause
      let queryParams = [limit, skip];
      let disasterQuery = `
        SELECT id, "eventName", "disasterType", "isActive", "createdAt", "updatedAt",
               ST_AsGeoJSON("affectedArea") as "affectedAreaGeoJSON",
               ST_X(ST_Centroid("affectedArea")) as center_longitude,
               ST_Y(ST_Centroid("affectedArea")) as center_latitude
        FROM disaster_events 
        ${whereClause}
        ORDER BY "createdAt" DESC
        LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}
      `;

      let totalQuery = `
        SELECT COUNT(*)::int as count
        FROM disaster_events 
        ${whereClause}
      `;

      const [disasters, totalResult] = await Promise.all([
        prisma.$queryRawUnsafe(disasterQuery, ...params, ...queryParams),
        prisma.$queryRawUnsafe(totalQuery, ...params)
      ]);

      const total = totalResult[0].count;

      const formattedDisasters = disasters.map((disaster) => ({
        id: disaster.id,
        eventName: disaster.eventName,
        disasterType: disaster.disasterType,
        isActive: disaster.isActive,
        createdAt: disaster.createdAt,
        updatedAt: disaster.updatedAt,
        affectedArea: JSON.parse(disaster.affectedAreaGeoJSON),
        center: {
          latitude: disaster.center_latitude,
          longitude: disaster.center_longitude,
        },
      }));

      res.json({
        success: true,
        message: "Disaster events retrieved successfully",
        data: {
          disasters: formattedDisasters,
          pagination: {
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
          },
          filters: {
            active,
            type: type || null,
            pointQuery: latitude && longitude ? { latitude, longitude } : null,
          },
        },
      });
    } catch (error) {
      console.error("Get disasters error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to retrieve disaster events",
        error:
          process.env.NODE_ENV === "development"
            ? error.message
            : "Internal server error",
      });
    }
  }
);

// =================== MAP DATA ENDPOINTS (PUBLIC) ===================

// @route   GET /api/map/events
// @desc    Returns all active DisasterEvents with their affectedArea polygons
// @access  Public
router.get("/map/events", async (req, res) => {
  try {
    const activeDisasters = await prisma.$queryRaw`
      SELECT id, "eventName", "disasterType", "isActive", "createdAt",
             ST_AsGeoJSON("affectedArea") as "affectedAreaGeoJSON",
             ST_X(ST_Centroid("affectedArea")) as center_longitude,
             ST_Y(ST_Centroid("affectedArea")) as center_latitude
      FROM disaster_events 
      WHERE "isActive" = true
      ORDER BY "createdAt" DESC
    `;

    const formattedEvents = activeDisasters.map((disaster) => ({
      id: disaster.id,
      eventName: disaster.eventName,
      disasterType: disaster.disasterType,
      isActive: disaster.isActive,
      createdAt: disaster.createdAt,
      affectedArea: JSON.parse(disaster.affectedAreaGeoJSON),
      center: {
        latitude: disaster.center_latitude,
        longitude: disaster.center_longitude,
      },
    }));

    res.json({
      success: true,
      message: `Found ${formattedEvents.length} active disaster events`,
      data: {
        events: formattedEvents,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Map events error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve map events",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : "Internal server error",
    });
  }
});

// @route   GET /api/map/sos
// @desc    Returns all SOS records with status NEW or ASSIGNED
// @access  Public
router.get("/map/sos", async (req, res) => {
  try {
    const activeSOS = await prisma.$queryRaw`
      SELECT s.id, s.text, s.status, s.category, s.urgency, s."createdAt",
             s.location[0] as longitude, s.location[1] as latitude,
             u."fullName" as creator_name, u.role as creator_role
      FROM sos_requests s
      JOIN users u ON s."createdById" = u.id
      WHERE s.status IN ('NEW', 'ASSIGNED')
      ORDER BY s."createdAt" DESC
    `;

    const formattedSOS = activeSOS.map((sos) => ({
      id: sos.id,
      text: sos.text,
      status: sos.status,
      category: sos.category,
      urgency: sos.urgency,
      createdAt: sos.createdAt,
      location: {
        latitude: sos.latitude,
        longitude: sos.longitude,
      },
      creator: {
        name: sos.creator_name,
        role: sos.creator_role,
      },
    }));

    res.json({
      success: true,
      message: `Found ${formattedSOS.length} active SOS requests`,
      data: {
        sosRequests: formattedSOS,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Map SOS error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve map SOS data",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : "Internal server error",
    });
  }
});

// @route   GET /api/map/heatmap
// @desc    Critical geospatial query - joins DisasterEvent and SOS tables using PostGIS ST_Within
// @access  Public
router.get("/map/heatmap", async (req, res) => {
  try {
    // Complex geospatial query to count SOS points within each disaster polygon
    // Convert PostgreSQL native points to PostGIS geometry for spatial join
    const heatmapData = await prisma.$queryRaw`
      SELECT 
        d.id,
        d."eventName",
        d."disasterType",
        d."createdAt",
        ST_X(ST_Centroid(d."affectedArea")) as center_longitude,
        ST_Y(ST_Centroid(d."affectedArea")) as center_latitude,
        COUNT(s.id) as sos_count,
        COUNT(CASE WHEN s.urgency = 'Critical' THEN 1 END) as critical_count,
        COUNT(CASE WHEN s.urgency = 'High' THEN 1 END) as high_count,
        COUNT(CASE WHEN s.urgency = 'Medium' THEN 1 END) as medium_count,
        COUNT(CASE WHEN s.urgency = 'Low' THEN 1 END) as low_count,
        ST_AsGeoJSON(d."affectedArea") as "affectedAreaGeoJSON"
      FROM disaster_events d
      LEFT JOIN sos_requests s ON ST_Within(
        ST_SetSRID(ST_MakePoint(s.location[0], s.location[1]), 4326), 
        d."affectedArea"
      )
      WHERE d."isActive" = true
      GROUP BY d.id, d."eventName", d."disasterType", d."createdAt", d."affectedArea"
      ORDER BY sos_count DESC, d."createdAt" DESC
    `;

    // Calculate impact level based on SOS count and urgency distribution
    const formattedHeatmap = heatmapData.map((item) => {
      const totalSOS = parseInt(item.sos_count);
      const criticalCount = parseInt(item.critical_count);
      const highCount = parseInt(item.high_count);

      let impact = "LOW";
      if (totalSOS === 0) {
        impact = "MINIMAL";
      } else if (criticalCount > 0 || totalSOS > 10) {
        impact = "CRITICAL";
      } else if (highCount > 0 || totalSOS > 5) {
        impact = "HIGH";
      } else if (totalSOS > 2) {
        impact = "MEDIUM";
      }

      return {
        id: item.id,
        eventName: item.eventName,
        disasterType: item.disasterType,
        impact,
        sosCount: totalSOS,
        urgencyBreakdown: {
          critical: parseInt(item.critical_count),
          high: parseInt(item.high_count),
          medium: parseInt(item.medium_count),
          low: parseInt(item.low_count),
        },
        center: {
          lat: item.center_latitude,
          lon: item.center_longitude,
        },
        affectedArea: JSON.parse(item.affectedAreaGeoJSON),
        createdAt: item.createdAt,
      };
    });

    // Calculate overall statistics
    const totalSOS = formattedHeatmap.reduce(
      (sum, item) => sum + item.sosCount,
      0
    );
    const totalEvents = formattedHeatmap.length;
    const criticalEvents = formattedHeatmap.filter(
      (item) => item.impact === "CRITICAL"
    ).length;

    res.json({
      success: true,
      message: `Heatmap data generated for ${totalEvents} active disasters with ${totalSOS} SOS requests`,
      data: {
        heatmap: formattedHeatmap,
        statistics: {
          totalEvents,
          totalSOS,
          criticalEvents,
          averageSOSPerEvent:
            totalEvents > 0 ? Math.round(totalSOS / totalEvents) : 0,
        },
        timestamp: new Date().toISOString(),
        note: "Data includes PostGIS ST_Within spatial joins for accurate geospatial analysis",
      },
    });
  } catch (error) {
    console.error("Heatmap error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to generate heatmap data",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : "Internal server error",
    });
  }
});

module.exports = router;
