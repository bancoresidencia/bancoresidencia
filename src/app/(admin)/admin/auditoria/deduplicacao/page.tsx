'use client';

import React from 'react';
import { ExternalLink, ShieldCheck, RefreshCw } from 'lucide-react';

export default function AdminAuditoriaDeduplicacaoPage() {
  const iframeUrl = 'http://localhost:3335/admin/auditoria/deduplicacao';

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] w-full bg-zinc-950 text-zinc-100">
      <div className="bg-zinc-900 border-b border-zinc-800 px-6 py-2.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span className="font-semibold text-white">Quarentena & Deduplicação Canônica (Frente 1)</span>
          <span className="text-zinc-400">• Servidor Ativo na porta 3335</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              const ifr = document.getElementById('dedupFrame') as HTMLIFrameElement;
              if (ifr) ifr.src = ifr.src;
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Recarregar</span>
          </button>
          <a
            href={iframeUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white font-medium transition"
          >
            <span>Abrir em Nova Aba</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <div className="flex-1 w-full bg-zinc-950 relative">
        <iframe
          id="dedupFrame"
          src={iframeUrl}
          className="w-full h-full border-0"
          title="Painel de Auditoria e Deduplicação"
        />
      </div>
    </div>
  );
}

