import { useState, useEffect, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Form, Button, Row, Col, Container, Alert } from "react-bootstrap";
import { FaCamera, FaPen } from "react-icons/fa";
import { toast } from "react-toastify";
import { useAppDispatch, useAppSelector } from "../reduxStore";
import { getErrorMessage } from "../utils/errorMessage";
import {
	useGetUserProfileQuery,
	useUpdateUserMutation
} from "../slices/usersApiSlice";
import {
	setCredentials,
	setProfile,
	clearProfile,
	logout
} from "../slices/authSlice";
import Loader from "../components/Loader";
import Avatar from "../components/Avatar";
import type { UserProfile } from "../types";

interface ProfileFormData {
	displayName: string;
	fullName: string;
	location: string;
	bio: string;
	phone: string;
	email: string;
	visibility: string;
}

const ProfilePage = () => {
	const dispatch = useAppDispatch();
    const navigate = useNavigate();
	const { profile, userInfo } = useAppSelector((state) => state.auth);

	const {
		data: userProfile,
		isLoading: isProfileLoading,
		error: profileError,
		refetch: refetchProfile
	} = useGetUserProfileQuery(undefined, { skip: !userInfo });

	const [updateUserProfile, { isLoading: isUpdating, error: updateError }] =
		useUpdateUserMutation();

	const [loading, setLoading] = useState(true); // Add loading state
	const [editMode, setEditMode] = useState(false);
	const [fullName, setFullName] = useState("");
	const [displayName, setDisplayName] = useState("");
	const [email, setEmail] = useState("");
	const [phone, setPhone] = useState("");
	const [bio, setBio] = useState("");
	const [location, setLocation] = useState("");
	const [visibility, setVisibility] = useState("");
	const [profilePicture, setProfilePicture] = useState<File | null>(null);
	const [profilePicturePreview, setProfilePicturePreview] = useState<
		string | null
	>(null);

    useEffect(() => {
        if (userInfo) {
          dispatch(clearProfile()); // Clears any previous profile data
          setLoading(true); // Sets loading to true when fetching new profile data
          refetchProfile()
            .then(response => {
              if (
                response.error &&
                "status" in response.error &&
                response.error.status === 401
              ) {
                // Logs out and redirects to login
                dispatch(logout());
                navigate("/login");
              }
            })
            .catch(error => console.error("Error fetching profile:", error));
        }
      }, [userInfo, refetchProfile, dispatch, navigate]);

	useEffect(() => {
		if (userProfile) {
			dispatch(setProfile(userProfile));
			setLoading(false); // Sets loading to false when profile data is set
		}
	}, [userProfile, dispatch]);

	// Copies the saved profile into the form fields
	const resetForm = (source: UserProfile) => {
		setFullName(source.fullName || "");
		setDisplayName(source.displayName || "");
		setEmail(source.email || "");
		setPhone(source.phone || "");
		setBio(source.bio || "");
		setLocation(source.location || "");
		setVisibility(source.visibility || "");
		setProfilePicture(null);
		setProfilePicturePreview(
			source.profilePicture
				? `data:${source.profilePicture.contentType};base64,${source.profilePicture.data}`
				: null
		);
	};

	useEffect(() => {
		if (profile) {
			resetForm(profile);
		}
	}, [profile]);

	const cancelEdit = () => {
		if (profile) resetForm(profile);
		setEditMode(false);
	};

	const handleProfilePictureChange = (e: ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (file) {
			setProfilePicture(file);

			const reader = new FileReader();
			reader.onloadend = () => {
				setProfilePicturePreview(reader.result as string);
			};
			reader.readAsDataURL(file);
		}
	};

	const handleProfileUpdate = async (userData: ProfileFormData) => {
		try {
			const formData = new FormData();
			formData.append("displayName", userData.displayName);
			formData.append("fullName", userData.fullName);
			formData.append("location", userData.location);
			formData.append("bio", userData.bio);
			formData.append("phone", userData.phone);
			formData.append("email", userData.email);
			formData.append("visibility", userData.visibility);
			if (profilePicture) {
				formData.append("profilePicture", profilePicture);
			}

			const res = await updateUserProfile(formData).unwrap();
			dispatch(setCredentials(res));
			toast.success("Profile updated");
			setEditMode(false);
			setLoading(false); // Set loading to false after update
		} catch (err) {
			toast.error(getErrorMessage(err));
			setLoading(false); // Set loading to false if there's an error
		}
	};

	const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();

		const userData: ProfileFormData = {
			displayName,
			fullName,
			location,
			bio,
			phone,
			email,
			visibility
		};

		await handleProfileUpdate(userData);
	};

	if (isProfileLoading || isUpdating || loading) {
		return (
			<div className="page-loader">
				<Loader />
			</div>
		);
	}

	const details: { label: string; value: string; wide?: boolean }[] = [
		{ label: "Full Name", value: fullName },
		{ label: "Phone", value: phone },
		{ label: "Location", value: location },
		{ label: "Visibility", value: visibility },
		{ label: "Bio", value: bio, wide: true }
	];

	return (
		<Container className="profile-page">
			{(profileError || updateError) && (
				<Alert variant="danger" className="profile-card mb-3">
					Error loading profile data
				</Alert>
			)}

			<article className="profile-card">
				<div className="profile-banner" />
				<div className="profile-body">
					<div className="profile-identity">
						<Avatar name={displayName || "?"} src={profilePicturePreview} size={104} />
						{!profilePicturePreview && <span className="visually-hidden">No profile picture</span>}
						<div className="min-w-0">
							<h1 className="profile-name text-truncate">{displayName}</h1>
							<div className="profile-email">{email}</div>
						</div>
						{!editMode && (
							<div className="profile-actions">
								<Button variant="ghost" onClick={() => setEditMode(true)}>
									<FaPen className="me-2" size={12} />
									Edit Profile
								</Button>
							</div>
						)}
					</div>

					<h2 className="profile-section-title">Profile Information</h2>

					{editMode ? (
						<Form onSubmit={submitHandler}>
							<div className="picture-upload">
								<Avatar name={displayName || "?"} src={profilePicturePreview} size={56} />
								<Form.Group controlId="profilePicture" className="flex-grow-1">
									<Form.Label>
										<FaCamera className="me-2" />
										Profile picture
									</Form.Label>
									<Form.Control
										type="file"
										accept="image/*"
										onChange={(e) =>
											handleProfilePictureChange(e as ChangeEvent<HTMLInputElement>)
										}
									/>
								</Form.Group>
							</div>

							<Row className="g-3">
								<Col md={6}>
									<Form.Group controlId="displayName">
										<Form.Label>Display Name</Form.Label>
										<Form.Control
											type="text"
											placeholder="Enter display name"
											value={displayName}
											onChange={(e) => setDisplayName(e.target.value)}
										/>
									</Form.Group>
								</Col>
								<Col md={6}>
									<Form.Group controlId="fullName">
										<Form.Label>Full Name</Form.Label>
										<Form.Control
											type="text"
											placeholder="Enter full name"
											value={fullName}
											onChange={(e) => setFullName(e.target.value)}
										/>
									</Form.Group>
								</Col>
								<Col md={6}>
									<Form.Group controlId="email">
										<Form.Label>Email Address</Form.Label>
										<Form.Control
											type="email"
											placeholder="Enter email"
											value={email}
											onChange={(e) => setEmail(e.target.value)}
										/>
									</Form.Group>
								</Col>
								<Col md={6}>
									<Form.Group controlId="phone">
										<Form.Label>Phone Number</Form.Label>
										<Form.Control
											type="text"
											placeholder="Enter phone number"
											value={phone}
											onChange={(e) => setPhone(e.target.value)}
										/>
									</Form.Group>
								</Col>
								<Col md={6}>
									<Form.Group controlId="location">
										<Form.Label>Location</Form.Label>
										<Form.Control
											type="text"
											placeholder="Enter location"
											value={location}
											onChange={(e) => setLocation(e.target.value)}
										/>
									</Form.Group>
								</Col>
								<Col md={6}>
									<Form.Group controlId="visibility">
										<Form.Label>Visibility</Form.Label>
										<Form.Select
											value={visibility}
											onChange={(e) => setVisibility(e.target.value)}>
											<option value="Public">Public</option>
											<option value="Private">Private</option>
											<option value="Friends Only">Friends Only</option>
										</Form.Select>
										<Form.Text className="form-help">
											Who can see your full name, bio, and location on your public profile.
											Your email and phone are never shown.
										</Form.Text>
									</Form.Group>
								</Col>
								<Col xs={12}>
									<Form.Group controlId="bio">
										<Form.Label>Bio</Form.Label>
										<Form.Control
											as="textarea"
											rows={3}
											placeholder="Tell people what you play"
											value={bio}
											onChange={(e) => setBio(e.target.value)}
										/>
									</Form.Group>
								</Col>
							</Row>

							<div className="d-flex justify-content-end gap-2 mt-4">
								<Button variant="link" className="text-muted-soft" onClick={cancelEdit}>
									Cancel
								</Button>
								<Button type="submit" className="px-4">
									Save
								</Button>
							</div>
						</Form>
					) : (
						<dl className="profile-details">
							{details.map(({ label, value, wide }) => (
								<div key={label} className={wide ? "wide" : undefined}>
									<dt>{label}</dt>
									<dd className={value ? undefined : "empty"}>{value || "Not set"}</dd>
								</div>
							))}
						</dl>
					)}
				</div>
			</article>
		</Container>
	);
};

export default ProfilePage;
