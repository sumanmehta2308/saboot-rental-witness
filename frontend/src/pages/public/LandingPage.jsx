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
} from 'lucide-react';
import BeforeAfterSlider from '../../components/camera/BeforeAfterSlider';

const DEMO_BEFORE_PHOTO =
  'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80';
const DEMO_AFTER_PHOTO =
  'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80';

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
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-12">
      
      <section className="grid gap-8 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:grid-cols-12 lg:p-10">
        <div className="flex flex-col justify-center lg:col-span-6">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-100">
            <ShieldCheck className="h-3.5 w-3.5" />
            Saboot v6.0 • Bilateral Cryptographic Witness
          </span>

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl lg:text-5xl">
            Your flat&apos;s honest witness for rental deposits.
          </h1>

          <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
            Saboot replaces guesswork and deposit disputes with SHA-256 sealed Move-In &amp; Move-Out
            room evidence, roommate-wise UPI &amp; Email-OTP refund ledgers, mid-stay incident logs,
            and impartial platform mediation.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
            >
              Explore Live Demo
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/verify"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Verify a Sealed Certificate
            </Link>
          </div>
        </div>

        
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Interactive Before/After Evidence Sandbox
              </span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                Drag Slider ↔
              </span>
            </div>
            <BeforeAfterSlider
              beforeUrl={DEMO_BEFORE_PHOTO}
              afterUrl={DEMO_AFTER_PHOTO}
              label="Living Room — Move-In vs Move-Out"
              heightClass="h-72"
            />
            <p className="mt-2.5 text-[11px] text-slate-500">
              During Move-Out, tenants align photos over a 30% Move-In ghost camera overlay so
              landlords &amp; mediators compare identical room framing side-by-side.
            </p>
          </div>
        </div>
      </section>

      
      <section className="rounded-2xl border border-slate-200/80 bg-[#0F172A] p-5 text-white shadow-sm">
        <form
          onSubmit={handleQuickVerify}
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2.5 sm:min-w-[230px]">
            <SearchCheck className="h-5 w-5 text-blue-400 shrink-0" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-blue-200">
                Zero-PII Quick Verifier
              </p>
              <p className="text-[11px] text-slate-300">
                Check any sealed PDF Master Seal Hash
              </p>
            </div>
          </div>
          <input
            type="text"
            value={quickHash}
            onChange={(e) => setQuickHash(e.target.value)}
            placeholder="Paste 64-character SHA-256 Master Seal Hash..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-600"
          >
            Verify Certificate →
          </button>
        </form>
      </section>

      
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">4-Stage Bilateral Evidence Lifecycle</h2>
          <p className="text-xs text-slate-600">
            Designed to protect both landlords and roommates from onboarding through final deposit
            closure.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: '01',
              icon: ClipboardCheck,
              title: 'Bilateral Room Onboarding',
              desc: 'Owners apply 1-click room & appliance templates; roommates join via 48h invite codes and log UPI/Bank deposit shares.',
            },
            {
              step: '02',
              icon: FileCheck2,
              title: 'SHA-256 3-Way PDF Seal',
              desc: 'Once approved room-by-room, a BullMQ worker streams raw photos, builds a chained SHA-256 PDF + QR, and emails all parties.',
            },
            {
              step: '03',
              icon: Wrench,
              title: 'Mid-Stay Incident Protection',
              desc: 'Normal wear, seepage, or aging appliance faults are logged and acknowledged mid-stay so they cannot trigger Move-Out deductions.',
            },
            {
              step: '04',
              icon: KeyRound,
              title: 'Fair Deduction & Email-OTP Refund',
              desc: 'Fair Deduction Meter + Free Mediator Desk settle claims, followed by proportional roommate refunds verified via 6-digit Email OTP.',
            },
          ].map((stage) => (
            <div
              key={stage.step}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700">
                  Stage {stage.step}
                </span>
                <stage.icon className="h-5 w-5 text-[#1D4ED8]" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-slate-900">{stage.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{stage.desc}</p>
            </div>
          ))}
        </div>
      </section>

      
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Production System Design Highlights</h2>
          <p className="text-xs text-slate-600">
            Horizontally scalable architecture paired with zero-budget cloud safeguards.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: CloudUpload,
              title: 'Zero-Bandwidth Direct Uploads',
              desc: 'Signed Cloudinary uploads keep binary media off Node.js API pods; private KYC uses authenticated expiring URLs.',
            },
            {
              icon: Cpu,
              title: 'Sequential Streaming SHA-256',
              desc: 'BullMQ worker hashes raw image streams one-by-one and resizes PDF derivatives to prevent 512MB RAM OOM spikes.',
            },
            {
              icon: Repeat,
              title: 'Redis Idempotency & Pub/Sub',
              desc: '24h Idempotency-Key guards prevent duplicate deposit/OTP mutations while Redis Pub/Sub bridges worker seals to WebSockets.',
            },
            {
              icon: Lock,
              title: 'Immutable Mongoose Guards',
              desc: 'Pre-save and query hooks block any mutation or deletion once an inspection transitions to SEALED.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
            >
              <item.icon className="h-5 w-5 text-emerald-600" />
              <h3 className="mt-3 text-sm font-bold text-slate-900">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-6 text-xs text-slate-500">
        <span className="flex items-center gap-1.5 font-medium text-slate-700">
          <Scale className="h-4 w-4 text-blue-700" />
          Saboot v6.0 — Bilateral Rental Evidence, Deposit Ledger &amp; Mediation
        </span>
        <span>Zero-PII Verification • SHA-256 Chained Certificates • Email-OTP Closure</span>
      </footer>
    </div>
  );
}
