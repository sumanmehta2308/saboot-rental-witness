import { User } from '../models/User.model.js';
import { generatePrivateKycSignedUrl } from '../config/cloudinary.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { createNotification } from '../services/notification.service.js';

export const submitOwnerVerification = asyncHandler(async (req, res) => {
  const { documentType, cloudinaryPublicId } = req.body;

  const user = await User.findById(req.user.id);
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  user.ownerVerification = {
    status: 'PENDING',
    documentType,
    cloudinaryPublicId,
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
  };
  await user.save();

  res.json({
    success: true,
    ownerVerification: {
      status: user.ownerVerification.status,
      documentType: user.ownerVerification.documentType,
    },
  });
});

export const listPendingVerifications = asyncHandler(async (_req, res) => {
  const pendingOwners = await User.find({ 'ownerVerification.status': 'PENDING' })
    .select('fullName email phone trustScore ownerVerification createdAt')
    .lean();

  const enriched = pendingOwners.map((owner) => ({
    ...owner,
    signedDocumentUrl: owner.ownerVerification?.cloudinaryPublicId
      ? generatePrivateKycSignedUrl(owner.ownerVerification.cloudinaryPublicId, 600)
      : null,
  }));

  res.json({ success: true, verifications: enriched });
});

export const reviewOwnerVerification = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { decision, rejectionReason } = req.body;

  const owner = await User.findById(userId);
  if (!owner) throw new AppError('Owner not found', 404, 'USER_NOT_FOUND');

  if (decision === 'VERIFIED') {
    owner.ownerVerification.status = 'VERIFIED';
    owner.ownerVerification.rejectionReason = null;
  } else {
    owner.ownerVerification.status = 'REJECTED';
    owner.ownerVerification.rejectionReason =
      rejectionReason || 'Document did not match property ownership details';
  }

  owner.ownerVerification.reviewedBy = req.user.id;
  owner.ownerVerification.reviewedAt = new Date();
  await owner.save();

  await createNotification({
    userId: owner._id,
    type: 'KYC_REVIEWED',
    title: decision === 'VERIFIED' ? 'Owner KYC Verified ✓' : 'Owner KYC Rejected',
    message:
      decision === 'VERIFIED'
        ? 'Your property ownership verification badge is now active.'
        : `KYC rejected: ${owner.ownerVerification.rejectionReason}`,
    link: '/owner/kyc',
  });

  res.json({
    success: true,
    userId: owner._id,
    status: owner.ownerVerification.status,
  });
});
