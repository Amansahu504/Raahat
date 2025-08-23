import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import "./Pages.css";

const Home = () => {
  const { isAuthenticated, user } = useSelector((state) => state.auth);

  return (
    <div className="home-container">
      <div className="hero-section">
        <div className="hero-content">
          <h1 className="hero-title">
            Welcome to <span className="brand-gradient">Raahat</span>
          </h1>
          <p className="hero-subtitle">
            A modern PERN stack application with serverless capabilities
          </p>
          <p className="hero-description">
            Built with PostgreSQL, Express.js, React, and Node.js. Features
            include user authentication, post management, real-time
            interactions, and AWS Lambda deployment support.
          </p>

          <div className="hero-actions">
            {isAuthenticated ? (
              <>
                <Link to="/dashboard" className="cta-button primary">
                  Go to Dashboard
                </Link>
                <Link to="/posts" className="cta-button secondary">
                  Browse Posts
                </Link>
              </>
            ) : (
              <>
                <Link to="/register" className="cta-button primary">
                  Get Started
                </Link>
                <Link to="/login" className="cta-button secondary">
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="hero-image">
          <div className="tech-stack">
            <div className="tech-item">
              <span className="tech-icon">🐘</span>
              <span>PostgreSQL</span>
            </div>
            <div className="tech-item">
              <span className="tech-icon">⚡</span>
              <span>Express.js</span>
            </div>
            <div className="tech-item">
              <span className="tech-icon">⚛️</span>
              <span>React</span>
            </div>
            <div className="tech-item">
              <span className="tech-icon">🟢</span>
              <span>Node.js</span>
            </div>
            <div className="tech-item">
              <span className="tech-icon">🔷</span>
              <span>Prisma</span>
            </div>
            <div className="tech-item">
              <span className="tech-icon">🚀</span>
              <span>AWS Lambda</span>
            </div>
          </div>
        </div>
      </div>

      <div className="features-section">
        <div className="container">
          <h2 className="section-title">Features</h2>
          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon">🔐</div>
              <h3>Secure Authentication</h3>
              <p>
                JWT-based authentication with bcrypt password hashing and rate
                limiting
              </p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">📝</div>
              <h3>Content Management</h3>
              <p>
                Create, edit, and manage posts with rich text content and
                publishing controls
              </p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">💬</div>
              <h3>Interactive Features</h3>
              <p>Like posts, add comments, and engage with the community</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">📱</div>
              <h3>Responsive Design</h3>
              <p>
                Mobile-first design that works seamlessly across all devices
              </p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">☁️</div>
              <h3>Serverless Ready</h3>
              <p>Deploy to AWS Lambda with serverless architecture support</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">⚡</div>
              <h3>High Performance</h3>
              <p>
                Optimized with Prisma ORM, caching, and efficient database
                queries
              </p>
            </div>
          </div>
        </div>
      </div>

      {isAuthenticated && (
        <div className="welcome-back-section">
          <div className="container">
            <div className="welcome-card">
              <h3>Welcome back, {user?.firstName || user?.username}! 👋</h3>
              <p>Ready to create something amazing today?</p>
              <div className="quick-actions">
                <Link to="/create-post" className="quick-action-btn">
                  ✍️ Write a Post
                </Link>
                <Link to="/posts" className="quick-action-btn">
                  📖 Read Posts
                </Link>
                <Link to="/profile" className="quick-action-btn">
                  👤 View Profile
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Home;
