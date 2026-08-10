import { Router, Response } from "express";
import prisma from "../lib/prisma";
import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/auth";

const router = Router();

/**
 * ============================================
 * REVIEW ROUTES
 * ============================================
 *
 * POST   /reviews       - Create review [AUTH]
 * GET    /reviews       - Get reviews [PUBLIC]
 * GET    /reviews/:id   - Get review [PUBLIC]
 * PATCH  /reviews/:id   - Update review [OWNER/ADMIN]
 * DELETE /reviews/:id   - Delete review [OWNER/ADMIN]
 */

/**
 * ============================================
 * POST /reviews
 * Create a review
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
        rating,
        comment,
        productId,
      } = req.body;

      // User comes from JWT
      const userId = req.user!.userId;

      // Validate required fields
      if (rating === undefined || !productId) {
        return res.status(400).json({
          success: false,
          message: "Rating and productId are required",
        });
      }

      // Validate rating
      if (
        typeof rating !== "number" ||
        rating < 1 ||
        rating > 5
      ) {
        return res.status(400).json({
          success: false,
          message: "Rating must be a number between 1 and 5",
        });
      }

      // Check user
      const user = await prisma.user.findFirst({
        where: {
          id: userId,
          isDeleted: false,
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Check product
      const product = await prisma.product.findFirst({
        where: {
          id: productId,
          isDeleted: false,
        },
      });

      if (!product) {
        return res.status(404).json({
          success: false,
          message: "Product not found",
        });
      }

      // Check existing review
      const existingReview =
        await prisma.review.findUnique({
          where: {
            userId_productId: {
              userId,
              productId,
            },
          },
        });

      // If active review already exists
      if (existingReview && !existingReview.isDeleted) {
        return res.status(409).json({
          success: false,
          message: "You have already reviewed this product",
        });
      }

      let review;

      // Restore previously deleted review
      if (existingReview) {
        review = await prisma.review.update({
          where: {
            id: existingReview.id,
          },

          data: {
            rating,
            comment,
            isDeleted: false,
            status: "PENDING",
          },

          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },

            product: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        });
      } else {
        // Create new review
        review = await prisma.review.create({
          data: {
            rating,
            comment,
            userId,
            productId,
            status: "PENDING",
          },

          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },

            product: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        });
      }

      return res.status(201).json({
        success: true,
        message: "Review created successfully",
        data: review,
      });
    } catch (error: any) {
      console.error("Create review error:", error);

      return res.status(500).json({
        success: false,
        message: "Error creating review",
      });
    }
  }
);

/**
 * ============================================
 * GET /reviews
 * Get all active reviews
 *
 * PUBLIC
 *
 * Optional:
 * ?productId=xxx
 * ?userId=xxx
 * ?status=APPROVED
 * ============================================
 */
router.get("/", async (req, res: Response) => {
  try {
    const productId = req.query.productId as
      | string
      | undefined;

    const userId = req.query.userId as
      | string
      | undefined;

    const status = req.query.status as
      | "PENDING"
      | "APPROVED"
      | "REJECTED"
      | undefined;

    const reviews = await prisma.review.findMany({
      where: {
        isDeleted: false,

        ...(productId && {
          productId,
        }),

        ...(userId && {
          userId,
        }),

        ...(status && {
          status,
        }),
      },

      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },

        product: {
          select: {
            id: true,
            name: true,
          },
        },
      },

      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      message: "Reviews fetched successfully",
      data: reviews,
    });
  } catch (error: any) {
    console.error("Get reviews error:", error);

    return res.status(500).json({
      success: false,
      message: "Error fetching reviews",
    });
  }
});

/**
 * ============================================
 * GET /reviews/:id
 * Get review by ID
 *
 * PUBLIC
 * ============================================
 */
router.get("/:id", async (req, res: Response) => {
  try {
    const id = req.params.id as string;

    const review = await prisma.review.findFirst({
      where: {
        id,
        isDeleted: false,
      },

      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },

        product: {
          select: {
            id: true,
            name: true,
            price: true,
          },
        },
      },
    });

    if (!review) {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Review fetched successfully",
      data: review,
    });
  } catch (error: any) {
    console.error("Get review error:", error);

    return res.status(500).json({
      success: false,
      message: "Error fetching review",
    });
  }
});

/**
 * ============================================
 * PATCH /reviews/:id
 * Update review
 *
 * OWNER OR ADMIN
 *
 * Normal user:
 * - Can update rating
 * - Can update comment
 *
 * Admin:
 * - Can update rating
 * - Can update comment
 * - Can update status
 * ============================================
 */
router.patch(
  "/:id",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = req.params.id as string;

      const {
        rating,
        comment,
        status,
      } = req.body;

      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // Find review
      const existingReview =
        await prisma.review.findFirst({
          where: {
            id,
            isDeleted: false,
          },
        });

      if (!existingReview) {
        return res.status(404).json({
          success: false,
          message: "Review not found",
        });
      }

      // Check ownership
      const isOwner =
        existingReview.userId === userId;

      const isAdmin =
        userRole === "ADMIN";

      if (!isOwner && !isAdmin) {
        return res.status(403).json({
          success: false,
          message:
            "You are not allowed to update this review",
        });
      }

      // Validate rating
      if (
        rating !== undefined &&
        (
          typeof rating !== "number" ||
          rating < 1 ||
          rating > 5
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Rating must be a number between 1 and 5",
        });
      }

      // Only admin can change review status
      if (
        status !== undefined &&
        !isAdmin
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only admins can change review status",
        });
      }

      // Update review
      const updatedReview =
        await prisma.review.update({
          where: {
            id,
          },

          data: {
            ...(rating !== undefined && {
              rating,
            }),

            ...(comment !== undefined && {
              comment,
            }),

            ...(status !== undefined &&
              isAdmin && {
                status,
              }),
          },

          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },

            product: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        });

      return res.status(200).json({
        success: true,
        message: "Review updated successfully",
        data: updatedReview,
      });
    } catch (error: any) {
      console.error("Update review error:", error);

      return res.status(500).json({
        success: false,
        message: "Error updating review",
      });
    }
  }
);

/**
 * ============================================
 * DELETE /reviews/:id
 * Soft delete review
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

      // Find review
      const review = await prisma.review.findFirst({
        where: {
          id,
          isDeleted: false,
        },
      });

      if (!review) {
        return res.status(404).json({
          success: false,
          message: "Review not found",
        });
      }

      // Check ownership
      const isOwner =
        review.userId === userId;

      const isAdmin =
        userRole === "ADMIN";

      if (!isOwner && !isAdmin) {
        return res.status(403).json({
          success: false,
          message:
            "You are not allowed to delete this review",
        });
      }

      // Soft delete
      await prisma.review.update({
        where: {
          id,
        },

        data: {
          isDeleted: true,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Review deleted successfully",
        data: {
          id,
        },
      });
    } catch (error: any) {
      console.error("Delete review error:", error);

      return res.status(500).json({
        success: false,
        message: "Error deleting review",
      });
    }
  }
);

export default router;