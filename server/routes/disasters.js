const express = require("express");
const { PrismaClient } = require("@prisma/client");
const { auth } = require("../middleware/auth");
const { body, validationResult, query } = require("express-validator");

const router = express.Router();
const prisma = new PrismaClient();

// @route   POST /api/disasters
// @desc    Create a new disaster event
// @access  Private (Admin/Department only)
router.post(
  "/",
  auth,
  [
    body("eventName")
      .isLength({ min: 3, max: 100 })
      .withMessage("Event name must be between 3 and 100 characters"),
    body("disasterType")
      .isIn(["FLOOD", "FIRE", "EARTHQUAKE", "CYCLONE"])
      .withMessage("Invalid disaster type"),
    body("coordinates")
      .isArray({ min: 4 })
      .withMessage("Coordinates must be an array with at least 4 points"),
    body("coordinates.*")
      .isArray({ min: 2, max: 2 })
      .withMessage("Each coordinate must be [longitude, latitude]"),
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

      // Check if user has permission
      if (!["ADMIN", "DEPARTMENT", "SUPER_ADMIN"].includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          message: "Access denied. Insufficient permissions.",
        });
      }

      const { eventName, disasterType, coordinates } = req.body;

      // Validate coordinates format
      for (const coord of coordinates) {
        if (
          coord.length !== 2 ||
          typeof coord[0] !== "number" ||
          typeof coord[1] !== "number" ||
          coord[1] < -90 ||
          coord[1] > 90 ||
          coord[0] < -180 ||
          coord[0] > 180
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid coordinates format. Use [longitude, latitude] format.",
          });
        }
      }

      // Ensure polygon is closed (first and last points are the same)
      const firstPoint = coordinates[0];
      const lastPoint = coordinates[coordinates.length - 1];
      if (firstPoint[0] !== lastPoint[0] || firstPoint[1] !== lastPoint[1]) {
        coordinates.push([firstPoint[0], firstPoint[1]]);
      }

      // Create polygon string for PostgreSQL native polygon type
      // PostgreSQL polygon format: ((x1,y1),(x2,y2),(x3,y3)...)
      const polygonString = `(${coordinates
        .map((coord) => `(${coord[0]},${coord[1]})`)
        .join(",")})`;

      // Create disaster event using raw SQL for PostgreSQL native polygon type
      const disaster = await prisma.$queryRaw`
        INSERT INTO disaster_events ("eventName", "disasterType", "affectedArea", "isActive", "createdAt", "updatedAt")
        VALUES (
          ${eventName},
          ${disasterType}::"DisasterType",
          ${polygonString}::polygon,
          true,
          NOW(),
          NOW()
        )
        RETURNING id, "eventName", "disasterType", "isActive", "createdAt"
      `;

      res.status(201).json({
        success: true,
        message: "Disaster event created successfully",
        data: {
          disaster: disaster[0],
          affectedArea: coordinates,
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

      const {
        page = 1,
        limit = 10,
        active = true,
        type,
        latitude,
        longitude,
      } = req.query;

      const offset = (page - 1) * limit;
      let whereClause = "";
      let params = [];

      // Build WHERE clause
      if (active !== undefined) {
        whereClause += `WHERE "isActive" = $${params.length + 1}`;
        params.push(active === "true" || active === true);
      }

      if (type) {
        whereClause += `${whereClause ? " AND" : "WHERE"} "disasterType" = $${
          params.length + 1
        }`;
        params.push(type);
      }

      // Add geospatial filtering if coordinates provided
      if (latitude && longitude) {
        // Using PostgreSQL point-in-polygon test with native polygon type
        const geoCondition = `${whereClause ? " AND" : "WHERE"} point($${
          params.length + 1
        }, $${params.length + 2}) <@ "affectedArea"`;
        whereClause += geoCondition;
        params.push(parseFloat(longitude));
        params.push(parseFloat(latitude));
      }

      const query = `
        SELECT 
          id,
          "eventName",
          "disasterType",
          "affectedArea"::text as "affectedAreaText",
          "isActive",
          "createdAt",
          "updatedAt"
        FROM disaster_events
        ${whereClause}
        ORDER BY "createdAt" DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `;

      params.push(parseInt(limit), offset);

      const disasters = await prisma.$queryRawUnsafe(query, ...params);

      // Parse polygon coordinates for each disaster
      const formattedDisasters = disasters.map((disaster) => {
        // Parse PostgreSQL polygon format: ((x1,y1),(x2,y2),...)
        const polygonText = disaster.affectedAreaText;
        let coordinates = [];

        // Remove outer parentheses and extract coordinate pairs
        if (polygonText.startsWith("(") && polygonText.endsWith(")")) {
          const innerContent = polygonText.slice(1, -1); // Remove outer parentheses

          // Match all coordinate pairs: (x,y)
          const coordMatches = innerContent.match(/\([^)]+\)/g);

          if (coordMatches) {
            coordinates = coordMatches.map((coordPair) => {
              // Remove parentheses and split by comma
              const cleanPair = coordPair.slice(1, -1); // Remove ( and )
              const [x, y] = cleanPair.split(",");
              return [parseFloat(x), parseFloat(y)];
            });
          }
        }

        return {
          ...disaster,
          affectedArea: {
            type: "Polygon",
            coordinates: [coordinates],
          },
          affectedAreaText: undefined, // Remove the raw text field
        };
      });

      // Get total count
      const countQuery = `
        SELECT COUNT(*) as total
        FROM disaster_events
        ${whereClause}
      `;

      const countParams = params.slice(0, whereClause ? params.length - 2 : 0);
      const totalResult = await prisma.$queryRawUnsafe(
        countQuery,
        ...countParams
      );
      const total = parseInt(totalResult[0].total);

      res.json({
        success: true,
        data: {
          disasters: formattedDisasters,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            pages: Math.ceil(total / limit),
          },
        },
      });
    } catch (error) {
      console.error("Get disasters error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch disaster events",
        error:
          process.env.NODE_ENV === "development"
            ? error.message
            : "Internal server error",
      });
    }
  }
);

// @route   GET /api/disasters/:id
// @desc    Get a specific disaster event
// @access  Public (with rate limiting)
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const disaster = await prisma.$queryRaw`
      SELECT 
        id,
        "eventName",
        "disasterType",
        ST_AsGeoJSON("affectedArea") as "affectedAreaGeoJSON",
        "isActive",
        "createdAt",
        "updatedAt"
      FROM disaster_events
      WHERE id = ${parseInt(id)}
    `;

    if (!disaster || disaster.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Disaster event not found",
      });
    }

    const disasterData = disaster[0];
    disasterData.affectedArea = JSON.parse(disasterData.affectedAreaGeoJSON);
    delete disasterData.affectedAreaGeoJSON;

    res.json({
      success: true,
      data: { disaster: disasterData },
    });
  } catch (error) {
    console.error("Get disaster error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch disaster event",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : "Internal server error",
    });
  }
});

// @route   PUT /api/disasters/:id
// @desc    Update disaster event status
// @access  Private (Admin/Department only)
router.put(
  "/:id",
  auth,
  [
    body("isActive")
      .optional()
      .isBoolean()
      .withMessage("isActive must be a boolean"),
    body("eventName")
      .optional()
      .isLength({ min: 3, max: 100 })
      .withMessage("Event name must be between 3 and 100 characters"),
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

      // Check if user has permission
      if (!["ADMIN", "DEPARTMENT", "SUPER_ADMIN"].includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          message: "Access denied. Insufficient permissions.",
        });
      }

      const { id } = req.params;
      const updateData = {};

      if (req.body.isActive !== undefined) {
        updateData.isActive = req.body.isActive;
      }

      if (req.body.eventName) {
        updateData.eventName = req.body.eventName;
      }

      const updatedDisaster = await prisma.disasterEvent.update({
        where: { id: parseInt(id) },
        data: updateData,
      });

      res.json({
        success: true,
        message: "Disaster event updated successfully",
        data: { disaster: updatedDisaster },
      });
    } catch (error) {
      console.error("Update disaster error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to update disaster event",
        error:
          process.env.NODE_ENV === "development"
            ? error.message
            : "Internal server error",
      });
    }
  }
);

// @route   GET /api/disasters/check-point/:lat/:lng
// @desc    Check if a point is within any active disaster area
// @access  Public (with rate limiting)
router.get("/check-point/:lat/:lng", async (req, res) => {
  try {
    const { lat, lng } = req.params;

    // Validate coordinates
    const latitude = parseFloat(lat);
    const longitude = parseFloat(lng);

    if (
      isNaN(latitude) ||
      isNaN(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid coordinates",
      });
    }

    const disasters = await prisma.$queryRaw`
      SELECT 
        id,
        "eventName",
        "disasterType",
        "isActive",
        "createdAt"
      FROM disaster_events
      WHERE "isActive" = true
        AND ST_Contains("affectedArea", ST_GeomFromText(${`POINT(${longitude} ${latitude})`}, 4326))
      ORDER BY "createdAt" DESC
    `;

    res.json({
      success: true,
      data: {
        inDisasterZone: disasters.length > 0,
        disasters: disasters,
      },
    });
  } catch (error) {
    console.error("Check point error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to check point",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : "Internal server error",
    });
  }
});

module.exports = router;
