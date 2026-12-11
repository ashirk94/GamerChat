import mongoose, {
	Schema,
	type HydratedDocument,
	type Model,
	type Types
} from "mongoose";
import bcrypt from "bcryptjs";

export interface IUser {
	email: string;
	password: string;
	displayName: string;
	profilePicture?: {
		data?: Buffer;
		contentType?: string;
	};
	socketId?: string;
	hasUnreadMessage?: boolean;
	isOnline?: boolean;
	admin?: boolean;
	fullName?: string;
	phone?: string;
	bio?: string;
	location?: string;
	visibility: string;
	groups: Types.ObjectId[];
}

export interface IUserMethods {
	matchPassword(enteredPassword: string): Promise<boolean>;
}

export type UserModelType = Model<IUser, object, IUserMethods>;
export type UserDocument = HydratedDocument<IUser, IUserMethods>;

// User model
const UserSchema = new Schema<IUser, UserModelType, IUserMethods>(
	{
		email: { type: String, required: true, unique: true },
		password: { type: String, required: true },
		displayName: { type: String, required: true },
		profilePicture: {
			data: Buffer,
			contentType: String
		},
		socketId: String,
		hasUnreadMessage: Boolean,
		isOnline: Boolean,
		admin: Boolean,
		fullName: String,
		phone: String,
		bio: String,
		location: String,
		visibility: {
			type: String,
			default: "Public"
		},
		groups: [
			{
				type: Schema.Types.ObjectId,
				ref: "Group"
			}
		]
	},
	{ timestamps: true }
);

// Hashes the password before saving it to the database
UserSchema.pre("save", async function (next) {
	if (!this.isModified("password")) {
		return next();
	}

	try {
		const salt = await bcrypt.genSalt(10);
		this.password = await bcrypt.hash(this.password, salt);
		next();
	} catch (error) {
		return next(error as Error);
	}
});

UserSchema.method(
	"matchPassword",
	async function (this: UserDocument, enteredPassword: string) {
		return bcrypt.compare(enteredPassword, this.password);
	}
);

// Creates user model
const User = mongoose.model<IUser, UserModelType>("User", UserSchema);

export default User;
