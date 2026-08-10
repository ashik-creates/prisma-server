import { Router, Response } from "express";
import prisma from "../lib/prisma";
import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/auth";

const router = Router();

/**
 * ============================================
 * CATEGORY ROUTES
 * ============================================
 *
 * POST   /categories        - Create category [ADMIN]
 * GET    /categories        - Get all categories [PUBLIC]
 * GET    /categories/:id    - Get category [PUBLIC]
 * PATCH  /categories/:id    - Update category [ADMIN]
 * DELETE /categories/:id    - Soft delete category [ADMIN]
 */

/**
 * ============================================
 * POST /categories
 * Create a new category
 *
 * ADMIN ONLY
 * ============================================
 */
router.post(
  "/",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      // Check admin permission
      if (req.user?.role !== "ADMIN") {
        return res.status(403).json({
          success: false,
          message: "Only admins can create categories",
        });
      }

      const { name } = req.body;

      // Validate input
      if (!name || typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Category name is required",
        });
      }

      const categoryName = name.trim();

      // Check duplicate category
      const existingCategory = await prisma.category.findUnique({
        where: {
          name: categoryName,
        },
      });

      if (existingCategory) {
        return res.status(409).json({
          success: false,
          message: "Category already exists",
        });
      }

      // Create category
      const category = await prisma.category.create({
        data: {
          name: categoryName,
        },
      });

      return res.status(201).json({
        success: true,
        message: "Category created successfully",
        data: category,
      });
    } catch (error) {
      console.error("Create category error:", error);

      return res.status(500).json({
        success: false,
        message: "Error creating category",
      });
    }
  }
);

/**
 * ============================================
 * GET /categories
 * Get all active categories
 *
 * PUBLIC ROUTE
 * ============================================
 */
router.get("/", async (_req, res: Response) => {
  try {
    const categories = await prisma.category.findMany({
      where: {
        isDeleted: false,
      },

      include: {
        products: {
          where: {
            isDeleted: false,
          },

          select: {
            id: true,
            name: true,
            price: true,
            status: true,
          },
        },
      },

      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      message: "Categories fetched successfully",
      data: categories,
    });
  } catch (error) {
    console.error("Get categories error:", error);

    return res.status(500).json({
      success: false,
      message: "Error fetching categories",
    });
  }
});

/**
 * ============================================
 * GET /categories/:id
 * Get category by ID
 *
 * PUBLIC ROUTE
 * ============================================
 */
router.get("/:id", async (req, res: Response) => {
  try {
    const id = req.params.id as string;

    const category = await prisma.category.findFirst({
      where: {
        id,
        isDeleted: false,
      },

      include: {
        products: {
          where: {
            isDeleted: false,
          },

          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            image: true,
            status: true,
          },
        },
      },
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Category fetched successfully",
      data: category,
    });
  } catch (error) {
    console.error("Get category error:", error);

    return res.status(500).json({
      success: false,
      message: "Error fetching category",
    });
  }
});

/**
 * ============================================
 * PATCH /categories/:id
 * Update category
 *
 * ADMIN ONLY
 * ============================================
 */
router.patch(
  "/:id",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      // Check admin permission
      if (req.user?.role !== "ADMIN") {
        return res.status(403).json({
          success: false,
          message: "Only admins can update categories",
        });
      }

      const id = req.params.id as string;
      const { name } = req.body;

      // Validate input
      if (!name || typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Category name is required",
        });
      }

      const categoryName = name.trim();

      // Check category exists
      const existingCategory = await prisma.category.findFirst({
        where: {
          id,
          isDeleted: false,
        },
      });

      if (!existingCategory) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      // Check duplicate name
      const duplicateCategory = await prisma.category.findFirst({
        where: {
          name: categoryName,
          id: {
            not: id,
          },
          isDeleted: false,
        },
      });

      if (duplicateCategory) {
        return res.status(409).json({
          success: false,
          message: "Category name already exists",
        });
      }

      // Update category
      const updatedCategory = await prisma.category.update({
        where: {
          id,
        },

        data: {
          name: categoryName,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Category updated successfully",
        data: updatedCategory,
      });
    } catch (error) {
      console.error("Update category error:", error);

      return res.status(500).json({
        success: false,
        message: "Error updating category",
      });
    }
  }
);

/**
 * ============================================
 * DELETE /categories/:id
 * Soft delete category
 *
 * ADMIN ONLY
 * ============================================
 */
router.delete(
  "/:id",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      // Check admin permission
      if (req.user?.role !== "ADMIN") {
        return res.status(403).json({
          success: false,
          message: "Only admins can delete categories",
        });
      }

      const id = req.params.id as string;

      // Check category exists
      const category = await prisma.category.findFirst({
        where: {
          id,
          isDeleted: false,
        },
      });

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      // Soft delete
      await prisma.category.update({
        where: {
          id,
        },

        data: {
          isDeleted: true,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Category deleted successfully",
        data: {
          id,
        },
      });
    } catch (error) {
      console.error("Delete category error:", error);

      return res.status(500).json({
        success: false,
        message: "Error deleting category",
      });
    }
  }
);

export default router;