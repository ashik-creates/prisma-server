import { Router, Request, Response } from "express";
import prisma from "../lib/prisma";
import bcrypt from "bcrypt";
import { generateToken } from "../lib/jwt";
import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/auth";

const router = Router();

// ============================================
// COOKIE CONFIGURATION
// ============================================

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

// ============================================
// USER ROUTES
// ============================================
//
// POST   /users/register   - Signup
// POST   /users/login      - Login
// POST   /users/logout     - Logout
// GET    /users/me         - Get current user
// GET    /users            - Get all users [AUTH]
// GET    /users/:id        - Get user by ID [AUTH]
// PATCH  /users/:id        - Update user [OWNER/ADMIN]
// DELETE /users/:id        - Soft delete user [OWNER/ADMIN]
//


// ============================================
// POST /users/register
// SIGNUP
//
// PUBLIC ROUTE
// ============================================

router.post(
  "/register",
  async (req: Request, res: Response) => {
    try {
      const { name, email, password } = req.body;

      // Validate required fields
      if (!name || !email || !password) {
        return res.status(400).json({
          success: false,
          message: "Name, email, and password are required",
        });
      }

      // Validate password
      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: "Password must be at least 6 characters",
        });
      }

      // Normalize email
      const normalizedEmail = email.trim().toLowerCase();

      // Check existing user
      const existingUser = await prisma.user.findUnique({
        where: {
          email: normalizedEmail,
        },
      });

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "Email already exists",
        });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);

      // Create user
      const newUser = await prisma.user.create({
        data: {
          name: name.trim(),
          email: normalizedEmail,
          password: hashedPassword,

          // Never allow client to choose ADMIN
          role: "USER",
        },

        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isDeleted: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      // Generate JWT
      const token = generateToken({
        userId: newUser.id,
        email: newUser.email,
        role: newUser.role,
      });

      // Store JWT in HTTP-only cookie
      res.cookie(
        "token",
        token,
        cookieOptions
      );

      return res.status(201).json({
        success: true,
        message: "Signup successful",

        data: {
          user: newUser,
        },
      });
    } catch (error) {
      console.error("Signup error:", error);

      return res.status(500).json({
        success: false,
        message: "Error creating user",
      });
    }
  }
);


// ============================================
// POST /users/login
// LOGIN
//
// PUBLIC ROUTE
// ============================================

router.post(
  "/login",
  async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;

      // Validate required fields
      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: "Email and password are required",
        });
      }

      // Normalize email
      const normalizedEmail = email.trim().toLowerCase();

      // Find active user
      const user = await prisma.user.findFirst({
        where: {
          email: normalizedEmail,
          isDeleted: false,
        },
      });

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      // Compare password
      const passwordMatch = await bcrypt.compare(
        password,
        user.password
      );

      if (!passwordMatch) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      // Generate JWT
      const token = generateToken({
        userId: user.id,
        email: user.email,
        role: user.role,
      });

      // Store JWT inside HTTP-only cookie
      res.cookie(
        "token",
        token,
        cookieOptions
      );

      return res.status(200).json({
        success: true,
        message: "Login successful",

        data: {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
          },
        },
      });
    } catch (error) {
      console.error("Login error:", error);

      return res.status(500).json({
        success: false,
        message: "Error logging in",
      });
    }
  }
);


// ============================================
// POST /users/logout
// LOGOUT
//
// PUBLIC ROUTE
// ============================================

router.post(
  "/logout",
  (req: Request, res: Response) => {
    try {
      res.clearCookie("token", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
      });

      return res.status(200).json({
        success: true,
        message: "Logout successful",
      });
    } catch (error) {
      console.error("Logout error:", error);

      return res.status(500).json({
        success: false,
        message: "Error logging out",
      });
    }
  }
);


// ============================================
// GET /users/me
// GET CURRENT LOGGED-IN USER
//
// AUTHENTICATED ROUTE
// ============================================

router.get(
  "/me",
  authMiddleware,
  async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    try {
      const userId = req.user!.userId;

      const user = await prisma.user.findFirst({
        where: {
          id: userId,
          isDeleted: false,
        },

        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isDeleted: true,
          createdAt: true,
          updatedAt: true,

          products: {
            where: {
              isDeleted: false,
            },

            select: {
              id: true,
              name: true,
              price: true,
              status: true,
              categoryId: true,
            },
          },

          reviews: {
            where: {
              isDeleted: false,
            },

            select: {
              id: true,
              rating: true,
              comment: true,
              status: true,
              productId: true,
              createdAt: true,
            },
          },
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Current user fetched successfully",
        data: user,
      });
    } catch (error) {
      console.error("Get current user error:", error);

      return res.status(500).json({
        success: false,
        message: "Error fetching current user",
      });
    }
  }
);


// ============================================
// GET /users
// GET ALL USERS
//
// AUTHENTICATED ROUTE
//
// Query:
// ?includeDeleted=true
//
// Only ADMIN can view deleted users.
// ============================================

router.get(
  "/",
  authMiddleware,
  async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    try {
      const includeDeleted =
        req.query.includeDeleted === "true";

      // Only admin can view deleted users
      if (
        includeDeleted &&
        req.user!.role !== "ADMIN"
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only admins can view deleted users",
        });
      }

      const users = await prisma.user.findMany({
        where: includeDeleted
          ? {}
          : {
              isDeleted: false,
            },

        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isDeleted: true,
          createdAt: true,
          updatedAt: true,
        },

        orderBy: {
          createdAt: "desc",
        },
      });

      return res.status(200).json({
        success: true,
        message: "Users fetched successfully",
        data: users,
      });
    } catch (error) {
      console.error("Get users error:", error);

      return res.status(500).json({
        success: false,
        message: "Error fetching users",
      });
    }
  }
);


// ============================================
// GET /users/:id
// GET SINGLE USER
//
// AUTHENTICATED ROUTE
// ============================================

router.get(
  "/:id",
  authMiddleware,
  async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    try {
      const id = req.params.id as string;

      const user = await prisma.user.findFirst({
        where: {
          id,
          isDeleted: false,
        },

        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isDeleted: true,
          createdAt: true,
          updatedAt: true,

          products: {
            where: {
              isDeleted: false,
            },

            select: {
              id: true,
              name: true,
              price: true,
              status: true,
              categoryId: true,
            },
          },

          reviews: {
            where: {
              isDeleted: false,
            },

            select: {
              id: true,
              rating: true,
              comment: true,
              status: true,
              productId: true,
              createdAt: true,
            },
          },
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      return res.status(200).json({
        success: true,
        message: "User fetched successfully",
        data: user,
      });
    } catch (error) {
      console.error("Get user error:", error);

      return res.status(500).json({
        success: false,
        message: "Error fetching user",
      });
    }
  }
);


// ============================================
// PATCH /users/:id
// UPDATE USER
//
// AUTHENTICATED ROUTE
//
// USER:
// - Can update themselves
//
// ADMIN:
// - Can update anyone
//
// Allowed fields:
// - name
// - email
//
// Role cannot be changed through this endpoint.
// ============================================

router.patch(
  "/:id",
  authMiddleware,
  async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    try {
      const id = req.params.id as string;

      const {
        name,
        email,
      } = req.body;

      const currentUserId =
        req.user!.userId;

      const currentUserRole =
        req.user!.role;

      // Check authorization
      const isOwner =
        currentUserId === id;

      const isAdmin =
        currentUserRole === "ADMIN";

      if (!isOwner && !isAdmin) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to update this user",
        });
      }

      // Check user exists
      const existingUser =
        await prisma.user.findFirst({
          where: {
            id,
            isDeleted: false,
          },
        });

      if (!existingUser) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Validate name
      if (
        name !== undefined &&
        !name.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Name cannot be empty",
        });
      }

      // Normalize email
      const normalizedEmail =
        email !== undefined
          ? email.trim().toLowerCase()
          : undefined;

      // Validate email
      if (
        normalizedEmail !== undefined &&
        !normalizedEmail
      ) {
        return res.status(400).json({
          success: false,
          message: "Email cannot be empty",
        });
      }

      // Check email uniqueness
      if (
        normalizedEmail &&
        normalizedEmail !== existingUser.email
      ) {
        const emailExists =
          await prisma.user.findUnique({
            where: {
              email: normalizedEmail,
            },
          });

        if (emailExists) {
          return res.status(409).json({
            success: false,
            message: "Email already in use",
          });
        }
      }

      // Update user
      const updatedUser =
        await prisma.user.update({
          where: {
            id,
          },

          data: {
            ...(name !== undefined && {
              name: name.trim(),
            }),

            ...(normalizedEmail !== undefined && {
              email: normalizedEmail,
            }),
          },

          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isDeleted: true,
            createdAt: true,
            updatedAt: true,
          },
        });

      /**
       * If the email changed, regenerate the JWT
       * because the old JWT contains the old email.
       */
      const token = generateToken({
        userId: updatedUser.id,
        email: updatedUser.email,
        role: updatedUser.role,
      });

      res.cookie(
        "token",
        token,
        cookieOptions
      );

      return res.status(200).json({
        success: true,
        message: "User updated successfully",
        data: {
          user: updatedUser,
        },
      });
    } catch (error) {
      console.error("Update user error:", error);

      return res.status(500).json({
        success: false,
        message: "Error updating user",
      });
    }
  }
);


// ============================================
// DELETE /users/:id
// SOFT DELETE USER
//
// AUTHENTICATED ROUTE
//
// USER:
// - Can delete themselves
//
// ADMIN:
// - Can delete anyone
// ============================================

router.delete(
  "/:id",
  authMiddleware,
  async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    try {
      const id = req.params.id as string;

      const currentUserId =
        req.user!.userId;

      const currentUserRole =
        req.user!.role;

      // Check authorization
      const isOwner =
        currentUserId === id;

      const isAdmin =
        currentUserRole === "ADMIN";

      if (!isOwner && !isAdmin) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to delete this user",
        });
      }

      // Check user exists
      const existingUser =
        await prisma.user.findFirst({
          where: {
            id,
            isDeleted: false,
          },
        });

      if (!existingUser) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Soft delete
      await prisma.user.update({
        where: {
          id,
        },

        data: {
          isDeleted: true,
        },
      });

      // If user deletes themselves,
      // remove authentication cookie.
      if (isOwner) {
        res.clearCookie("token", {
          httpOnly: true,
          secure:
            process.env.NODE_ENV === "production",
          sameSite: "lax",
        });
      }

      return res.status(200).json({
        success: true,
        message: "User deleted successfully",
        data: {
          id,
        },
      });
    } catch (error) {
      console.error("Delete user error:", error);

      return res.status(500).json({
        success: false,
        message: "Error deleting user",
      });
    }
  }
);

export default router;