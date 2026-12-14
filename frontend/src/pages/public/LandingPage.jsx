import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  FileCheck2,
  Scale,
  ArrowRight,
  SearchCheck,
  CloudUpload,
  Cpu,
  Lock,
  Repeat,
  Wrench,
  KeyRound,
  ClipboardCheck,
  CheckCircle2,
} from 'lucide-react';
import BeforeAfterSlider from '../../components/camera/BeforeAfterSlider';

const DEMO_BEFORE_PHOTO = '/demo/room-movein.jpg';
const DEMO_AFTER_PHOTO = '/demo/room-moveout.jpg';

export default function LandingPage() {
  const navigate = useNavigate();
  const [quickHash, setQuickHash] = useState('');

  const handleQuickVerify = (e) => {
    e.preventDefault();
    const trimmed = quickHash.trim();
    if (!trimmed) {
      navigate('/verify');
      return;
    }
    navigate(`/verify/${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 space-y-10">
      {/* Editorial Hero */}
      <section className="sb-card overflow-hidden p-5 sm:p-8 lg:p-9">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0F766E] ring-1 ring-teal-200">
              <ShieldCheck className="h-4 w-4" />
              Bilateral Rental Evidence &amp; Deposit Ledger
            </span>

            <h1 className="font-display text-3xl font-extrabold leading-[1.15] text-[#111827] sm:text-4xl">
              Your flat&apos;s honest witness for rental deposits.
            </h1>

            <p className="text-sm sm:text-base leading-relaxed text-gray-600">
              Saboot replaces WhatsApp screenshots and deposit guesswork with mutually approved
              Move-In &amp; Move-Out room inspections, chained SHA-256 PDF certificates, UPI deposit
              ledgers, and Email-OTP refund closure.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/login" className="sb-btn-primary px-5 py-2.5 text-sm sm:text-base">
                <span>Explore Live Demo</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/verify" className="sb-btn-secondary px-5 py-2.5 text-sm sm:text-base">
                Verify a Sealed Certificate
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-gray-100 pt-4">
              <div>
                <p className="font-display text-lg font-bold text-[#111827]">SHA-256</p>
                <p className="text-xs sm:text-sm text-gray-500">Chained photo seals</p>
              </div>
              <div>
                <p className="font-display text-lg font-bold text-[#111827]">UPI + OTP</p>
                <p className="text-xs sm:text-sm text-gray-500">Refund proof ledger</p>
              </div>
              <div>
                <p className="font-display text-lg font-bold text-[#111827]">Zero-PII</p>
                <p className="text-xs sm:text-sm text-gray-500">Public certificate check</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl border border-gray-200 bg-[#F4F5F7] p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                  Interactive Move-In / Move-Out Comparison
                </span>
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#0F766E] shadow-xs ring-1 ring-gray-200">
                  Drag Slider ↔
                </span>
              </div>
              <BeforeAfterSlider
                beforeUrl={DEMO_BEFORE_PHOTO}
                afterUrl={DEMO_AFTER_PHOTO}
                label="Living Room — Move-In vs Move-Out"
                heightClass="h-72 sm:h-80"
              />
              <p className="mt-3 text-xs sm:text-sm text-gray-600">
                During Move-Out, tenants align photos using a 30% Move-In ghost overlay so landlords
                and mediators compare identical framing side-by-side.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Public Verifier Strip */}
      <section className="rounded-xl bg-[#111827] p-6 text-white shadow-sm">
        <form
          onSubmit={handleQuickVerify}
          className="flex flex-col gap-4 lg:flex-row lg:items-center"
        >
          <div className="flex items-center gap-3 lg:min-w-[270px]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-white">
              <SearchCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Zero-PII Quick Seal Check</p>
              <p className="text-xs text-gray-300">
                Verify any sealed PDF Master Seal Hash publicly
              </p>
            </div>
          </div>

          <input
            type="text"
            value={quickHash}
            onChange={(e) => setQuickHash(e.target.value)}
            placeholder="Paste 64-character SHA-256 Master Seal Hash..."
            className="flex-1 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2.5 font-mono text-sm text-white placeholder:text-gray-400 focus:border-teal-400 focus:outline-none"
          />

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D9488]"
          >
            <span>Verify Certificate</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </section>

      {/* 4-Stage Workflow */}
      <section id="how-it-works" className="space-y-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-[#111827] sm:text-3xl">
            How Saboot works from move-in to deposit refund
          </h2>
          <p className="mt-2 text-base text-gray-600">
            Built around bilateral consent so neither landlord nor tenant can alter evidence
            unilaterally.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: '01',
              icon: ClipboardCheck,
              title: 'Room Inventory & Deposit Ledger',
              desc: 'Owners configure rooms, appliance age, and capped cleaning charges (≤ ₹500). Roommates join via 48h invite codes and log UPI/Bank deposit shares.',
            },
            {
              step: '02',
              icon: FileCheck2,
              title: '3-Way SHA-256 Sealed PDF',
              desc: 'Once the owner approves every room, a background worker re-hashes raw photos, generates a chained QR PDF, and emails every party.',
            },
            {
              step: '03',
              icon: Wrench,
              title: 'Mid-Stay Incident Log',
              desc: 'Seepage, electrical faults, or normal wear during the stay are logged with photos and acknowledged so they cannot cause unfair move-out deductions.',
            },
            {
              step: '04',
              icon: KeyRound,
              title: 'Fair Meter & Email-OTP Closure',
              desc: 'Move-out claims pass through an age-aware Fair Deduction Meter and free Mediator Desk before Email-OTP verified proportional refunds.',
            },
          ].map((stage) => (
            <div key={stage.step} className="sb-card p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-700">
                    Step {stage.step}
                  </span>
                  <stage.icon className="h-5 w-5 text-[#0F766E]" />
                </div>
                <h3 className="mt-4 text-base font-bold text-gray-900">{stage.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{stage.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Practical Rental Safeguards */}
      <section className="sb-card p-6 sm:p-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#111827]">
              Designed for real Indian tenancies
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-gray-600">
              No escrow lock-in or payment gateway fees—deposits stay directly between owner and
              tenants while Saboot maintains an auditable proof trail.
            </p>
          </div>
          <div className="lg:col-span-7 grid gap-4 sm:grid-cols-2">
            {[
              'Pre-agreed cleaning charges capped at ₹500 max',
              'Multi-roommate split accounting with ₹1 rounding precision',
              'Private Owner KYC (Electricity Bill / Tax Receipt) behind expiring Admin links',
              'Non-blocking GPS distance tag + live Ghost Camera overlay',
            ].map((point) => (
              <div
                key={point}
                className="flex items-start gap-2.5 rounded-lg border border-gray-200 bg-gray-50 p-4"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
                <span className="text-sm font-medium text-gray-800">{point}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture Highlights */}
      <section className="space-y-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-[#111827]">
            System Engineering Highlights
          </h2>
          <p className="mt-1.5 text-base text-gray-600">
            Stateless horizontal design engineered for reliability and zero-budget cloud tiers.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: CloudUpload,
              title: 'Zero-Bandwidth Direct Uploads',
              desc: 'Signed Cloudinary uploads keep image bytes off Node.js API servers; KYC docs use authenticated 10-minute signed URLs.',
            },
            {
              icon: Cpu,
              title: 'Sequential Streaming SHA-256',
              desc: 'BullMQ worker verifies client-server byte digests sequentially and resizes PDF assets to keep memory bounded.',
            },
            {
              icon: Repeat,
              title: 'Redis Idempotency & Pub/Sub',
              desc: 'Atomic NX in-flight locks + 24h Idempotency-Key caching guard mutations while Redis Pub/Sub updates WebSockets live.',
            },
            {
              icon: Lock,
              title: 'Immutable Mongoose Guards',
              desc: 'Schema pre-save and query hooks block edits or deletions once an inspection transitions to SEALED.',
            },
          ].map((item) => (
            <div key={item.title} className="sb-card p-6">
              <item.icon className="h-6 w-6 text-[#0F766E]" />
              <h3 className="mt-4 text-base font-bold text-gray-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-6 text-sm text-gray-500">
        <span className="flex items-center gap-2 font-semibold text-gray-800">
          <Scale className="h-4 w-4 text-[#0F766E]" />
          Saboot v6.0 — Bilateral Rental Evidence, Deposit Ledger &amp; Mediation
        </span>
        <span>Zero-PII Verification • SHA-256 Chained Certificates • Email-OTP Closure</span>
      </footer>
    </div>
  );
}
