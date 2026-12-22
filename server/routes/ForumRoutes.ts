import express from "express";
import {
	listPosts,
	createPost,
	getPost,
	createReply,
	deletePost,
	deleteReply,
	listPlayers
} from "../controllers/ForumController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.get("/posts", listPosts); // GET /api/forum/posts
router.post("/posts", createPost);
router.get("/posts/:postId", getPost);
router.delete("/posts/:postId", deletePost);
router.post("/posts/:postId/replies", createReply);
router.delete("/posts/:postId/replies/:replyId", deleteReply);
router.get("/players", listPlayers); // GET /api/forum/players

export default router;
