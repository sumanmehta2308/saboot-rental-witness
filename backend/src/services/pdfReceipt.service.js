import PDFDocument from 'pdfkit';

export async function generateSettlementReceiptPdfBuffer({
  tenancy,
  unit,
  building,
  owner,
  moveIn,
  moveOut,
  dispute,
}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 44, size: 'A4' });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const totalDeposit = Number(unit?.securityDepositAmount || 0);
    const cleaningCharge = Number(unit?.preAgreedCleaningCharge || 0);
    const totalApprovedDeduction =
      dispute?.status === 'RESOLVED'
        ? Number(dispute.finalApprovedDeduction || cleaningCharge)
        : cleaningCharge;
    const damageDeduction = Math.max(0, totalApprovedDeduction - cleaningCharge);
    const netRefunded = Math.max(0, totalDeposit - totalApprovedDeduction);

    // Header
    doc.fontSize(20).fillColor('#0F766E').text('SABOOT — FINAL DEPOSIT SETTLEMENT RECEIPT');
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .fillColor('#4B5563')
      .text(`Generated: ${new Date().toUTCString()}   •   Tenancy ID: ${tenancy._id}`);
    doc.moveDown(0.8);

    // Property & Parties
    doc.fontSize(12).fillColor('#111827').text('Property & Tenancy Summary', { underline: true });
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .fillColor('#1F2937')
      .text(`Building: ${building?.buildingName || 'Property'} — Unit: ${unit?.unitNumber || ''}`)
      .text(
        `Address: ${building?.address?.street || ''}, ${building?.address?.city || ''}, ${building?.address?.state || ''} - ${building?.address?.pincode || ''}`
      )
      .text(`Landlord / Owner: ${owner?.fullName || 'Owner'} (${owner?.email || ''})`)
      .text(
        `Move-In Date: ${new Date(tenancy.moveInDate).toLocaleDateString()}   •   Settlement Status: ${tenancy.status}`
      );
    if (tenancy.leaseDetails?.monthlyRent) {
      doc.text(`Monthly Rent: INR ${tenancy.leaseDetails.monthlyRent}   •   Notice Period: ${tenancy.leaseDetails.noticePeriodDays ?? 30} days`);
    }

    doc.moveDown(0.8);

    // Financial Breakdown
    doc.fontSize(12).fillColor('#111827').text('Financial Settlement Breakdown', { underline: true });
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .fillColor('#1F2937')
      .text(`Total Verified Security Deposit: INR ${totalDeposit}`)
      .text(`Less Pre-Agreed Cleaning Charge: - INR ${cleaningCharge}`)
      .text(`Less Approved Damage Deductions: - INR ${damageDeduction}`)
      .font('Helvetica-Bold')
      .fillColor('#0F766E')
      .text(`Net Refunded Across Roommates: INR ${netRefunded}`)
      .font('Helvetica')
      .fillColor('#1F2937');

    if (dispute?.mediatorDecisionNote) {
      doc.moveDown(0.3).text(`Settlement / Mediator Note: ${dispute.mediatorDecisionNote}`);
    }

    doc.moveDown(0.8);

    // Roommate Breakdown
    doc.fontSize(12).fillColor('#111827').text('Roommate-Wise Refund & Email-OTP Closure', { underline: true });
    doc.moveDown(0.3);

    for (const p of tenancy.tenants || []) {
      const name = p.userId?.fullName || 'Roommate';
      const email = p.userId?.email || '';
      const share = Number(p.depositShareAmount || 0);
      const refund = Number(p.refundRecord?.refundableAmount || 0);
      const utr = p.refundRecord?.utrNumber || 'N/A';
      const verifiedAt = p.refundRecord?.verifiedAt
        ? new Date(p.refundRecord.verifiedAt).toUTCString()
        : 'Pending';

      doc
        .fontSize(10)
        .fillColor('#111827')
        .text(`${name} (${email}) ${p.isPrimary ? '[Primary]' : ''}`)
        .fillColor('#4B5563')
        .text(
          `   Deposit Share: INR ${share}   |   Refunded: INR ${refund}   |   UTR: ${utr}   |   OTP Verified: ${verifiedAt}`
        );
      doc.moveDown(0.25);
    }

    doc.moveDown(0.6);

    // Cryptographic Anchor References
    doc.fontSize(12).fillColor('#111827').text('Linked Cryptographic Seal Hashes', { underline: true });
    doc.moveDown(0.3);
    doc
      .fontSize(9)
      .fillColor('#374151')
      .text(`Move-In Seal Hash:  ${moveIn?.cryptographicProof?.masterSealHash || 'N/A'}`)
      .text(`Move-Out Seal Hash: ${moveOut?.cryptographicProof?.masterSealHash || 'Not Sealed'}`);

    doc.end();
  });
}
