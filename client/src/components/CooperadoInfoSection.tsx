import React from "react";
import { User, Building, MapPin, Phone, Mail } from "lucide-react";

interface CooperadoInfoSectionProps {
  cooperadoName?: string | null;
  cooperadoId?: number | null;
  contractName?: string | null;
  ticketDescription?: string | null;
}

export function CooperadoInfoSection({
  cooperadoName,
  cooperadoId,
  contractName,
  ticketDescription,
}: CooperadoInfoSectionProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-100">
        <h3 className="text-sm font-semibold text-blue-900 flex items-center gap-2">
          <User size={16} className="text-blue-600" />
          Cooperado / Contrato
        </h3>
      </div>

      {/* Conteúdo */}
      <div className="p-4 space-y-4">
        {/* Informações do Cooperado */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">
              Cooperado
            </label>
            <p className="text-sm font-medium text-slate-800">
              {cooperadoName || "Não informado"}
            </p>
            {cooperadoId && (
              <p className="text-xs text-slate-500 mt-0.5">ID: {cooperadoId}</p>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">
              Coordenador
            </label>
            <p className="text-sm text-slate-600">Não atribuído</p>
          </div>
        </div>

        {/* Contrato */}
        <div>
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">
            Contrato
          </label>
          <div className="flex items-center gap-2">
            <Building size={14} className="text-slate-400" />
            <p className="text-sm text-slate-700">
              {contractName || "Contrato não informado"}
            </p>
          </div>
        </div>

        {/* Origem */}
        <div>
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">
            Origem do Contato
          </label>
          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 bg-green-50 border border-green-200 rounded-lg">
              <span className="text-xs font-semibold text-green-700">WhatsApp</span>
            </div>
          </div>
        </div>

        {/* Descrição do Ticket */}
        {ticketDescription && (
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">
              Descrição
            </label>
            <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
              {ticketDescription}
            </p>
          </div>
        )}

        {/* Botões de Ação */}
        <div className="pt-3 border-t border-slate-100 flex gap-2">
          <button className="flex-1 px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors">
            Ver Cooperados
          </button>
          <button className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors">
            Mesclar
          </button>
        </div>
      </div>
    </div>
  );
}
