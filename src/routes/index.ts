import { Router } from "express";

import users from "../services/users";
import products from "../services/products";
import categories from "../services/categories";
import reviews from "../services/reviews";

const router = Router();

router.use("/users", users);
router.use("/products", products);
router.use("/categories", categories);
router.use("/reviews", reviews);

export default router;