import { User } from '../models/User.model.js';
import { AuditHistory } from '../models/AuditHistory.model.js';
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

  const [owner, adminActor] = await Promise.all([
    User.findById(userId),
    User.findById(req.user.id).select('fullName email systemRole').lean(),
  ]);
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

  await AuditHistory.create({
    category: 'ADMIN_KYC_REVIEW',
    actorId: req.user.id,
    actorName: adminActor?.fullName || 'Saboot Admin',
    actorEmail: adminActor?.email || req.user.email || '',
    actorRole: adminActor?.systemRole || req.user.systemRole || 'ADMIN',
    targetUserId: owner._id,
    decision,
    summary:
      decision === 'VERIFIED'
        ? `Approved Owner KYC (${owner.ownerVerification?.documentType || 'DOCUMENT'}) for ${owner.fullName}`
        : `Rejected Owner KYC for ${owner.fullName}: ${owner.ownerVerification.rejectionReason}`,
    metadata: {
      ownerName: owner.fullName,
      ownerEmail: owner.email,
      ownerPhone: owner.phone,
      documentType: owner.ownerVerification?.documentType || null,
      rejectionReason: owner.ownerVerification?.rejectionReason || null,
    },
  });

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

export const listAdminVerificationHistory = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));

  const [auditEntries, reviewedOwners] = await Promise.all([
    AuditHistory.find({ category: 'ADMIN_KYC_REVIEW' })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),
    User.find({
      'ownerVerification.status': { $in: ['VERIFIED', 'REJECTED'] },
      'ownerVerification.reviewedBy': { $ne: null },
    })
      .populate('ownerVerification.reviewedBy', 'fullName email systemRole')
      .select('fullName email phone ownerVerification updatedAt')
      .sort({ 'ownerVerification.reviewedAt': -1 })
      .limit(limit)
      .lean(),
  ]);

  const coveredTargetIds = new Set(auditEntries.map((e) => String(e.targetUserId)));

  const fallbackEntries = reviewedOwners
    .filter((owner) => !coveredTargetIds.has(String(owner._id)))
    .map((owner) => ({
      _id: `legacy-kyc-${owner._id}`,
      category: 'ADMIN_KYC_REVIEW',
      actorId: owner.ownerVerification?.reviewedBy?._id || null,
      actorName: owner.ownerVerification?.reviewedBy?.fullName || 'Saboot Admin',
      actorEmail: owner.ownerVerification?.reviewedBy?.email || '',
      actorRole: owner.ownerVerification?.reviewedBy?.systemRole || 'ADMIN',
      targetUserId: owner._id,
      decision: owner.ownerVerification?.status,
      summary: `${owner.ownerVerification?.status === 'VERIFIED' ? 'Approved' : 'Rejected'} Owner KYC (${owner.ownerVerification?.documentType || 'DOCUMENT'}) for ${owner.fullName}`,
      metadata: {
        ownerName: owner.fullName,
        ownerEmail: owner.email,
        ownerPhone: owner.phone,
        documentType: owner.ownerVerification?.documentType || null,
        rejectionReason: owner.ownerVerification?.rejectionReason || null,
      },
      createdAt: owner.ownerVerification?.reviewedAt || owner.updatedAt,
    }));

  const history = [...auditEntries, ...fallbackEntries].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  res.json({ success: true, history });
});
