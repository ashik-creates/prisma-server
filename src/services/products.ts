import { Router, Response } from "express";
import prisma from "../lib/prisma";
import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/auth";

const router = Router();

/**
 * ============================================
 * PRODUCT ROUTES
 * ============================================
 *
 * POST   /products       - Create product [AUTH]
 * GET    /products       - Get all products [PUBLIC]
 * GET    /products/:id   - Get product [PUBLIC]
 * PATCH  /products/:id   - Update product [OWNER/ADMIN]
 * DELETE /products/:id   - Soft delete [OWNER/ADMIN]
 */

/**
 * ============================================
 * POST /products
 * Create a new product
 *
 * AUTHENTICATED USER
 * ============================================
 */
router.post(
  "/",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        name,
        description,
        price,
        image,
        status,
        categoryId,
      } = req.body;

      // Seller comes from JWT
      const sellerId = req.user!.userId;

      // Validate required fields
      if (!name || price === undefined || !categoryId) {
        return res.status(400).json({
          success: false,
          message: "Name, price, and categoryId are required",
        });
      }

      // Validate price
      if (Number(price) < 0) {
        return res.status(400).json({
          success: false,
          message: "Price cannot be negative",
        });
      }

      // Check category
      const category = await prisma.category.findFirst({
        where: {
          id: categoryId,
          isDeleted: false,
        },
      });

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      // Check seller
      const seller = await prisma.user.findFirst({
        where: {
          id: sellerId,
          isDeleted: false,
        },
      });

      if (!seller) {
        return res.status(404).json({
          success: false,
          message: "Seller not found",
        });
      }

      // Create product
      const product = await prisma.product.create({
        data: {
          name,
          description,
          price,
          image,
          status: status || "ACTIVE",
          categoryId,
          sellerId,
        },

        include: {
          category: {
            select: {
              id: true,
              name: true,
            },
          },

          seller: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      return res.status(201).json({
        success: true,
        message: "Product created successfully",
        data: product,
      });
    } catch (error: any) {
      console.error("Create product error:", error);

      return res.status(500).json({
        success: false,
        message: "Error creating product",
      });
    }
  }
);

/**
 * ============================================
 * GET /products
 * Get all active products
 *
 * PUBLIC
 *
 * Query:
 * ?categoryId=xxx
 * ?status=ACTIVE
 * ============================================
 */
router.get("/", async (req, res: Response) => {
  try {
    const categoryId = req.query.categoryId as string | undefined;
    const status = req.query.status as
      | "ACTIVE"
      | "INACTIVE"
      | "ARCHIVED"
      | undefined;

    const products = await prisma.product.findMany({
      where: {
        isDeleted: false,

        ...(categoryId && {
          categoryId,
        }),

        ...(status && {
          status,
        }),
      },

      include: {
        category: {
          select: {
            id: true,
            name: true,
          },
        },

        seller: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },

      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      message: "Products fetched successfully",
      data: products,
    });
  } catch (error: any) {
    console.error("Get products error:", error);

    return res.status(500).json({
      success: false,
      message: "Error fetching products",
    });
  }
});

/**
 * ============================================
 * GET /products/:id
 * Get product by ID
 *
 * PUBLIC
 * ============================================
 */
router.get("/:id", async (req, res: Response) => {
  try {
    const id = req.params.id as string;

    const product = await prisma.product.findFirst({
      where: {
        id,
        isDeleted: false,
      },

      include: {
        category: {
          select: {
            id: true,
            name: true,
          },
        },

        seller: {
          select: {
            id: true,
            name: true,
            email: true,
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

            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },

          orderBy: {
            createdAt: "desc",
          },
        },
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product fetched successfully",
      data: product,
    });
  } catch (error: any) {
    console.error("Get product error:", error);

    return res.status(500).json({
      success: false,
      message: "Error fetching product",
    });
  }
});

/**
 * ============================================
 * PATCH /products/:id
 * Update product
 *
 * OWNER OR ADMIN
 * ============================================
 */
router.patch(
  "/:id",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = req.params.id as string;

      const {
        name,
        description,
        price,
        image,
        status,
        categoryId,
      } = req.body;

      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // Find product
      const existingProduct = await prisma.product.findFirst({
        where: {
          id,
          isDeleted: false,
        },
      });

      if (!existingProduct) {
        return res.status(404).json({
          success: false,
          message: "Product not found",
        });
      }

      // Only owner or admin can update
      const isOwner = existingProduct.sellerId === userId;
      const isAdmin = userRole === "ADMIN";

      if (!isOwner && !isAdmin) {
        return res.status(403).json({
          success: false,
          message: "You are not allowed to update this product",
        });
      }

      // Validate price
      if (price !== undefined && Number(price) < 0) {
        return res.status(400).json({
          success: false,
          message: "Price cannot be negative",
        });
      }

      // Check category if changing
      if (categoryId) {
        const category = await prisma.category.findFirst({
          where: {
            id: categoryId,
            isDeleted: false,
          },
        });

        if (!category) {
          return res.status(404).json({
            success: false,
            message: "Category not found",
          });
        }
      }

      // Update product
      const updatedProduct = await prisma.product.update({
        where: {
          id,
        },

        data: {
          ...(name !== undefined && {
            name,
          }),

          ...(description !== undefined && {
            description,
          }),

          ...(price !== undefined && {
            price,
          }),

          ...(image !== undefined && {
            image,
          }),

          ...(status !== undefined && {
            status,
          }),

          ...(categoryId !== undefined && {
            categoryId,
          }),
        },

        include: {
          category: {
            select: {
              id: true,
              name: true,
            },
          },

          seller: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      return res.status(200).json({
        success: true,
        message: "Product updated successfully",
        data: updatedProduct,
      });
    } catch (error: any) {
      console.error("Update product error:", error);

      return res.status(500).json({
        success: false,
        message: "Error updating product",
      });
    }
  }
);

/**
 * ============================================
 * DELETE /products/:id
 * Soft delete product
 *
 * OWNER OR ADMIN
 * ============================================
 */
router.delete(
  "/:id",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = req.params.id as string;

      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // Find product
      const product = await prisma.product.findFirst({
        where: {
          id,
          isDeleted: false,
        },
      });

      if (!product) {
        return res.status(404).json({
          success: false,
          message: "Product not found",
        });
      }

      // Check owner/admin
      const isOwner = product.sellerId === userId;
      const isAdmin = userRole === "ADMIN";

      if (!isOwner && !isAdmin) {
        return res.status(403).json({
          success: false,
          message: "You are not allowed to delete this product",
        });
      }

      // Soft delete
      await prisma.product.update({
        where: {
          id,
        },

        data: {
          isDeleted: true,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Product deleted successfully",
        data: {
          id,
        },
      });
    } catch (error: any) {
      console.error("Delete product error:", error);

      return res.status(500).json({
        success: false,
        message: "Error deleting product",
      });
    }
  }
);

export default router;