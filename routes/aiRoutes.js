import { Router } from "express";
import { chatWithSahulatAi } from "../controllers/aiController.js";

const router = Router();

router.post("/chat", chatWithSahulatAi);

export default router;
