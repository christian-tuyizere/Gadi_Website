import { ArrowRight, Sparkles } from 'lucide-react';
import { HERO_IMAGE_URL } from '../data/seedProducts';
import type { Lang } from '../utils/i18n';

interface LanguageGateModalProps {
  isOpen: boolean;
  onSelect: (lang: Lang) => void;
}

export function LanguageGateModal({ isOpen, onSelect }: LanguageGateModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#1A0D18]/80 backdrop-blur-md flex items-center justify-center p-0 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-screen-title"
    >
      <div className="w-full min-h-[100dvh] sm:min-h-0 sm:max-w-[960px] bg-[#FAF6F0] sm:rounded-3xl sm:border sm:border-[#E5D4BD]/60 shadow-[0_32px_90px_rgba(20,8,18,0.55)] overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Editorial Visual Side */}
        <div className="relative md:col-span-6 min-h-[260px] sm:min-h-[300px] md:min-h-[540px] bg-[#361130] flex flex-col justify-between overflow-hidden">
          <img
            src={HERO_IMAGE_URL}
            alt="AuraMart Kigali curated perfumes and daily essentials"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#240B20]/95 via-[#3B1335]/50 to-[#240B20]/45" />

          <div className="relative z-10 p-6 sm:p-8 flex items-center justify-between">
            <span className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              AuraMart
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F8D06B] px-3 py-1 rounded-full bg-white/10 border border-[#F8D06B]/35 backdrop-blur-sm">
              Kigali
            </span>
          </div>

          <div className="relative z-10 p-6 sm:p-8 space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#F8D06B]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Curated Boutique</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white leading-[1.12] text-balance">
              Signature Scents &amp; Daily Essentials
            </h2>
            <p className="text-xs sm:text-sm text-[#F3E7D7]/90 leading-relaxed max-w-sm">
              Authentic perfumes, body mists, undergarments, caps, hair bonnets, belts, and jewelry delivered across Kigali.
            </p>
          </div>
        </div>

        {/* Language Selection Side */}
        <div className="md:col-span-6 bg-white p-7 sm:p-10 md:p-12 flex flex-col justify-between gap-8">
          <div className="space-y-2.5 pt-1">
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--am-gold-ink)]">
              Welcome · Murakaza neza
            </div>
            <h1
              id="welcome-screen-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-[var(--am-ink)] leading-tight"
            >
              Choose your language
            </h1>
            <p className="text-sm text-[var(--am-muted)] leading-relaxed">
              Hitamo ururimi ushaka gukoresha mbere yo gutangira guhaha.
            </p>
          </div>

          <div className="space-y-3.5">
            <button
              type="button"
              onClick={() => onSelect('en')}
              className="group w-full min-h-[76px] px-5 py-4 rounded-2xl bg-[#4A1942] hover:bg-[#3A1134] text-white text-left flex items-center justify-between gap-4 shadow-md shadow-[#4A1942]/15 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-bold tracking-wider px-2 py-0.5 rounded bg-[#F8D06B] text-[#1E1420]">
                    EN
                  </span>
                  <span className="text-lg font-bold">English</span>
                </div>
                <div className="text-xs text-[#F5E9D6]/90">
                  Continue shopping in English
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-[#F8D06B] transition-transform duration-200 group-hover:translate-x-1 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onSelect('rw')}
              className="group w-full min-h-[76px] px-5 py-4 rounded-2xl bg-[#FFF8E7] hover:bg-[#FDEFC8] border-2 border-[#E6C574] text-[#1E1420] text-left flex items-center justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-bold tracking-wider px-2 py-0.5 rounded bg-[#4A1942] text-white">
                    RW
                  </span>
                  <span className="text-lg font-bold">Kinyarwanda</span>
                </div>
                <div className="text-xs text-[#6E4D08]">
                  Komeza ugura mu Kinyarwanda
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-[#4A1942] transition-transform duration-200 group-hover:translate-x-1 shrink-0" />
            </button>
          </div>

          <div className="border-t border-[var(--am-border)] pt-5 flex flex-col gap-1.5 text-center sm:text-left">
            <div className="text-xs font-semibold text-[var(--am-ink)]">
              MTN MoMo · Airtel Money · WhatsApp Delivery
            </div>
            <div className="text-[11px] text-[var(--am-muted)]">
              Switch languages anytime in the top menu · Wahindura ururimi igihe icyo ari cyo cyose
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
