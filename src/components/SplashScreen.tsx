import React from 'react';

interface SplashScreenProps {
  fadingOut: boolean;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ fadingOut }) => {
  return (
    <div
      className={`fixed inset-0 z-[100] bg-slate-950 flex flex-col items-center justify-center px-6 transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center text-center">
        <div className="absolute -inset-8 bg-emerald-500/15 blur-3xl rounded-full pointer-events-none" />
        <div className="relative w-28 h-28 rounded-3xl overflow-hidden border border-emerald-500/35 shadow-2xl shadow-emerald-500/10 bg-slate-900 flex items-center justify-center">
          <img
            src="/pwa-512x512.png"
            alt="Logo NutriFlow"
            className="w-full h-full object-cover"
          />
        </div>
        <h1 className="relative mt-5 text-3xl font-extrabold tracking-tight text-white">
          Nutri<span className="text-emerald-400">Flow</span>
        </h1>
        <p className="relative mt-1.5 text-xs font-medium tracking-wider uppercase text-slate-400">
          Calorias · Hidratação · Saúde
        </p>
      </div>
    </div>
  );
};
