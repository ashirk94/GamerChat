import express from "express";
import {
	getFriends,
	sendFriendRequest,
	acceptFriendRequest,
	declineFriendRequest,
	cancelFriendRequest,
	removeFriend
} from "../controllers/FriendController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.get("/", getFriends); // GET /api/friends
router.post("/requests", sendFriendRequest); // POST /api/friends/requests
router.post("/requests/:requestId/accept", acceptFriendRequest);
router.post("/requests/:requestId/decline", declineFriendRequest);
router.delete("/requests/:requestId", cancelFriendRequest);
router.delete("/:userId", removeFriend); // DELETE /api/friends/:userId

export default router;
