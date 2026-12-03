import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  Hand,
  PlusCircle,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { GOAL_CONFIG } from '../data/foods';
import type { FoodCatalogItem, UserProfile } from '../types/nutriflow';
import { CompareFoodsModal } from './FoodModals';

interface GuidesTabProps {
  profile: UserProfile;
  catalog: FoodCatalogItem[];
  onQuickSelectFoodForToday: (foodId: string, qty: number) => void;
}

type GuideCategory = 'todos' | 'proteinas' | 'carbos' | 'gorduras' | 'liquidos';

interface VisualPortionGuide {
  id: string;
  category: Exclude<GuideCategory, 'todos'>;
  visualCue: string;
  title: string;
  weightText: string;
  examples: string;
  estimateText: string;
  quickFoodId: string;
  quickQty: number;
  illustration: 'palm' | 'fist' | 'cupped' | 'thumb' | 'spoon' | 'glass';
}

const PORTION_GUIDES: VisualPortionGuide[] = [
  {
    id: 'palm_chicken',
    category: 'proteinas',
    visualCue: 'Palma da mão (sem os dedos)',
    title: 'Carnes, Frango ou Peixe',
    weightText: '100g a 120g',
    examples: '1 filé de frango médio, 1 bife de patinho ou 1 posta de peixe',
    estimateText: '~160 a 210 kcal · 27g a 32g proteína',
    quickFoodId: 'frango_peito_grelhado',
    quickQty: 100,
    illustration: 'palm',
  },
  {
    id: 'two_eggs',
    category: 'proteinas',
    visualCue: 'Tamanho de 2 ovos médios',
    title: 'Ovos Inteiros',
    weightText: '2 unidades (~100g)',
    examples: '2 ovos cozidos, mexidos ou omelete simples com pouco óleo',
    estimateText: '~145 kcal · 12,6g proteína',
    quickFoodId: 'ovo_cozido_un',
    quickQty: 2,
    illustration: 'cupped',
  },
  {
    id: 'fist_rice',
    category: 'carbos',
    visualCue: '1 punho fechado (ou 4 col. sopa)',
    title: 'Arroz, Cuscuz ou Macarrão',
    weightText: '100g a 130g',
    examples: '4 colheres de sopa cheias de arroz cozido, cuscuz ou massa',
    estimateText: '~130 a 165 kcal · 26g a 33g carboidrato',
    quickFoodId: 'arroz_branco',
    quickQty: 100,
    illustration: 'fist',
  },
  {
    id: 'ladle_beans',
    category: 'carbos',
    visualCue: '1 concha média / mão em concha',
    title: 'Feijão ou Leguminosas',
    weightText: '100g a 120g',
    examples: '1 concha média de feijão carioca ou preto com caldo',
    estimateText: '~85 kcal · 5g proteína · fibras',
    quickFoodId: 'feijao_carioca',
    quickQty: 100,
    illustration: 'cupped',
  },
  {
    id: 'fist_tubers',
    category: 'carbos',
    visualCue: '1 punho fechado',
    title: 'Batata, Mandioca ou Batata-doce',
    weightText: '120g a 150g',
    examples: '1 pedaço médio de mandioca cozida ou 1 batata-doce média',
    estimateText: '~100 a 150 kcal · energia limpa',
    quickFoodId: 'batata_doce_cozida',
    quickQty: 150,
    illustration: 'fist',
  },
  {
    id: 'thumb_fat',
    category: 'gorduras',
    visualCue: 'Ponta do polegar (1 falange)',
    title: 'Manteiga, Azeite ou Requeijão',
    weightText: '10g (~1 col. chá rasa)',
    examples: 'Quantidade certa para passar no pão ou finalizar a comida',
    estimateText: '~70 a 80 kcal · gorduras concentradas',
    quickFoodId: 'margarina_manteiga',
    quickQty: 10,
    illustration: 'thumb',
  },
  {
    id: 'two_thumbs_cheese',
    category: 'gorduras',
    visualCue: '2 dedos juntos (2 fatias médias)',
    title: 'Queijo Mussarela ou Minas',
    weightText: '30g a 40g',
    examples: '2 fatias de mussarela ou 1 fatia média de queijo fresco',
    estimateText: '~100 a 130 kcal · 7g a 9g proteína',
    quickFoodId: 'queijo_mussarela',
    quickQty: 40,
    illustration: 'thumb',
  },
  {
    id: 'spoon_oats',
    category: 'carbos',
    visualCue: '2 colheres de sopa cheias',
    title: 'Aveia em Flocos',
    weightText: '30g',
    examples: 'Para misturar com banana, iogurte ou vitamina',
    estimateText: '~118 kcal · 4g proteína · fibras',
    quickFoodId: 'aveia_flocos',
    quickQty: 30,
    illustration: 'spoon',
  },
  {
    id: 'glass_milk',
    category: 'liquidos',
    visualCue: '1 copo americano padrão',
    title: 'Leite, Café c/ Leite ou Suco',
    weightText: '200 ml',
    examples: '1 copo cheio no café da manhã ou lanche da tarde',
    estimateText: '~90 a 125 kcal por copo',
    quickFoodId: 'leite_integral_ml',
    quickQty: 200,
    illustration: 'glass',
  },
];

const CATEGORY_TABS: { id: GuideCategory; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'proteinas', label: 'Proteínas' },
  { id: 'carbos', label: 'Carboidratos' },
  { id: 'gorduras', label: 'Gorduras e Queijos' },
  { id: 'liquidos', label: 'Líquidos' },
];

const HandIllustration: React.FC<{ type: VisualPortionGuide['illustration'] }> = ({ type }) => {
  if (type === 'palm') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 text-emerald-400" fill="none">
        <rect x="13" y="18" width="22" height="20" rx="8" stroke="currentColor" strokeWidth="2.2" fill="currentColor" fillOpacity="0.14" />
        <path d="M16 18V10M21 18V7M27 18V8M32 18V12M13 26L8 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.45" />
      </svg>
    );
  }
  if (type === 'fist') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 text-amber-400" fill="none">
        <rect x="11" y="14" width="26" height="22" rx="9" stroke="currentColor" strokeWidth="2.2" fill="currentColor" fillOpacity="0.15" />
        <path d="M17 14V22M23 14V22M29 14V22M13 28H26" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'cupped') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 text-sky-400" fill="none">
        <path d="M9 22C9 31 15.5 37 24 37C32.5 37 39 31 39 22" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="24" cy="21" rx="12" ry="5" stroke="currentColor" strokeWidth="2" fill="currentColor" fillOpacity="0.16" />
      </svg>
    );
  }
  if (type === 'thumb') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 text-teal-400" fill="none">
        <path d="M18 38V20C18 15 21 12 24 12C27 12 30 15 30 20V38" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="19.5" y="13.5" width="9" height="10" rx="4.5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  if (type === 'spoon') {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 text-amber-300" fill="none">
        <ellipse cx="18" cy="18" rx="9" ry="6.5" transform="rotate(-25 18 18)" stroke="currentColor" strokeWidth="2.2" fill="currentColor" fillOpacity="0.16" />
        <path d="M25 23L39 37" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="w-10 h-10 text-sky-400" fill="none">
      <path d="M15 11H33L30 37H18L15 11Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M16.8 22H31.2L30 35H18L16.8 22Z" fill="currentColor" fillOpacity="0.22" />
    </svg>
  );
};

export const GuidesTab: React.FC<GuidesTabProps> = ({
  profile,
  catalog,
  onQuickSelectFoodForToday,
}) => {
  const [category, setCategory] = useState<GuideCategory>('todos');
  const [compareOpen, setCompareOpen] = useState(false);

  const goalCfg = GOAL_CONFIG[profile.goal] || GOAL_CONFIG.maintain;

  const filteredGuides = PORTION_GUIDES.filter(
    (g) => category === 'todos' || g.category === category,
  );

  return (
    <section className="space-y-6">
      {/* Cabeçalho & Regra do Prato Equilibrado */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-slate-900 rounded-3xl p-6 border border-slate-800 flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <Utensils className="w-5 h-5 text-emerald-400" />
                <span>Prato Equilibrado Sem Balança</span>
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Regra visual simples para montar almoço e jantar fora de casa ou no trabalho.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="inline-flex items-center gap-1.5 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-bold px-3.5 py-2 min-h-[40px] rounded-xl transition whitespace-nowrap shrink-0"
            >
              <ArrowLeftRight className="w-4 h-4" /> Comparar 2 Alimentos
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            <div className="sm:col-span-5 flex justify-center">
              <svg viewBox="0 0 180 180" className="w-40 h-40">
                <circle cx="90" cy="90" r="84" fill="#0a0c0d" stroke="#2e353a" strokeWidth="3" />
                {/* Metade esquerda: Salada / Legumes */}
                <path
                  d="M90,14 A76,76 0 0,0 90,166 Z"
                  fill="rgba(36,192,132,0.18)"
                  stroke="#24c084"
                  strokeWidth="2"
                />
                {/* Quarto superior direito: Proteína */}
                <path
                  d="M90,14 A76,76 0 0,1 166,90 L90,90 Z"
                  fill="rgba(242,124,144,0.18)"
                  stroke="#f27c90"
                  strokeWidth="2"
                />
                {/* Quarto inferior direito: Carboidrato */}
                <path
                  d="M90,90 L166,90 A76,76 0 0,1 90,166 Z"
                  fill="rgba(238,179,75,0.18)"
                  stroke="#eeb34b"
                  strokeWidth="2"
                />
                <text x="52" y="86" textAnchor="middle" fill="#6ee7b7" fontSize="14" fontWeight="800">
                  50%
                </text>
                <text x="52" y="102" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontWeight="600">
                  Salada
                </text>
                <text x="122" y="58" textAnchor="middle" fill="#fda4af" fontSize="13" fontWeight="800">
                  25%
                </text>
                <text x="122" y="72" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontWeight="600">
                  Proteína
                </text>
                <text x="122" y="122" textAnchor="middle" fill="#fcd34d" fontSize="13" fontWeight="800">
                  25%
                </text>
                <text x="122" y="136" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontWeight="600">
                  Carbo
                </text>
              </svg>
            </div>

            <div className="sm:col-span-7 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5 pb-2 border-b border-slate-800/80">
                <span className="font-extrabold text-emerald-400 tabular-nums shrink-0 w-9">50%</span>
                <div>
                  <p className="font-bold text-white">Salada e Legumes</p>
                  <p className="text-slate-400 text-[11px]">Alface, tomate, repolho, cenoura, chuchu ou abóbora.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 pb-2 border-b border-slate-800/80">
                <span className="font-extrabold text-rose-400 tabular-nums shrink-0 w-9">25%</span>
                <div>
                  <p className="font-bold text-white">Carnes ou Ovos</p>
                  <p className="text-slate-400 text-[11px]">1 palma de mão de frango, carne, peixe ou 2 a 3 ovos.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="font-extrabold text-amber-400 tabular-nums shrink-0 w-9">25%</span>
                <div>
                  <p className="font-bold text-white">Arroz, Feijão ou Raízes</p>
                  <p className="text-slate-400 text-[11px]">Arroz com feijão, batata, mandioca ou macarrão na medida.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Estratégia Prática do Objetivo */}
        <div className="lg:col-span-5 bg-slate-900 rounded-3xl p-6 border border-slate-800 flex flex-col justify-between space-y-4">
          <div>
            <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Estratégia do Seu Objetivo
            </span>
            <h3 className="text-base font-extrabold text-white mt-1">{goalCfg.label}</h3>
            <p className="text-xs text-slate-300 leading-relaxed mt-2">{goalCfg.advice}</p>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-800">
            <div>
              <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1 mb-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Priorizar no dia a dia
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">{goalCfg.eatMore}</p>
            </div>
            <div className="pt-2 border-t border-slate-800/70">
              <span className="text-[11px] font-bold text-rose-400 block mb-1">
                Evitar ou reduzir
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">{goalCfg.avoid}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Guia Visual com as Mãos e Utensílios */}
      <div className="bg-slate-900 rounded-3xl p-6 border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Hand className="w-5 h-5 text-emerald-400" />
              <span>Guia de Porções com a Mão & Utensílios</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Toque em qualquer porção abaixo para já pré-carregar no seu registro de hoje.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
            <BookOpen className="w-3.5 h-3.5" /> {filteredGuides.length} referências rápidas
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`text-xs font-bold px-3.5 py-2 min-h-[38px] rounded-xl border transition whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGuides.map((guide) => (
            <div
              key={guide.id}
              className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-2 shrink-0">
                  <HandIllustration type={guide.illustration} />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-emerald-400 block leading-snug">
                    {guide.visualCue}
                  </span>
                  <h3 className="text-sm font-extrabold text-white mt-0.5 leading-tight">
                    {guide.title}
                  </h3>
                  <span className="text-xs font-bold text-sky-300 tabular-nums block mt-0.5">
                    {guide.weightText}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs text-slate-300 leading-relaxed">{guide.examples}</p>
                <p className="text-[11px] font-semibold text-slate-400 tabular-nums">
                  {guide.estimateText}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onQuickSelectFoodForToday(guide.quickFoodId, guide.quickQty)}
                className="w-full inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-emerald-500/15 border border-slate-800 hover:border-emerald-500/40 text-emerald-300 font-bold text-xs py-2.5 min-h-[42px] rounded-xl transition"
              >
                <PlusCircle className="w-3.5 h-3.5" /> Registrar no Painel
              </button>
            </div>
          ))}
        </div>
      </div>

      <CompareFoodsModal
        open={compareOpen}
        catalog={catalog}
        onClose={() => setCompareOpen(false)}
        onSelectFood={(foodId, qty) => onQuickSelectFoodForToday(foodId, qty)}
      />
    </section>
  );
};
