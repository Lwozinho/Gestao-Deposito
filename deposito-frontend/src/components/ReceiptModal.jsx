import { useState } from 'react';
import { Printer } from 'lucide-react';
import Modal from './Modal';
import { formatCurrency, formatDateTime } from '../utils/format';
import { buildReceiptData } from '../utils/receipt';

export default function ReceiptModal({ isOpen, onClose, sale, title = 'Cupom Não-Fiscal' }) {
  const [paperWidth, setPaperWidth] = useState('80mm');
  const receipt = buildReceiptData(sale);

  if (!receipt) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={`Venda #${receipt.saleId} · ${formatDateTime(receipt.date)}`}
      size="sm"
      footer={
        <>
          <div className="mr-auto flex items-center gap-1 rounded-lg border border-border bg-surface p-0.5 text-xs">
            {['58mm', '80mm'].map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setPaperWidth(size)}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  paperWidth === size
                    ? 'bg-primary text-on-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {size}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface-subtle"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Imprimir</span>
          </button>
        </>
      }
    >
      <div className="flex justify-center">
        <div
          data-paper={paperWidth}
          className={`receipt-print-area w-full rounded-lg border border-dashed border-border bg-white p-4 font-mono text-xs text-slate-900 ${
            paperWidth === '58mm' ? 'max-w-[260px]' : 'max-w-[330px]'
          }`}
        >
          <div className="border-b border-dashed border-slate-400 pb-2 text-center">
            <p className="text-sm font-bold uppercase tracking-wide">{receipt.storeName}</p>
            <p className="text-[11px] font-semibold uppercase text-slate-700">{receipt.storeSubtitle}</p>
            {receipt.storeSlogan && (
              <p className="text-[10px] italic text-slate-600">{receipt.storeSlogan}</p>
            )}
            <p className="mt-1 text-[11px] font-semibold text-slate-700">
              {receipt.status === 'aberta' ? 'EXTRATO PARCIAL DE COMANDA' : 'COMPROVANTE DE VENDA'}
            </p>
          </div>

          <div className="space-y-0.5 border-b border-dashed border-slate-400 py-2 text-[11px]">
            <div className="flex justify-between">
              <span>Pedido:</span>
              <span className="font-bold">#{receipt.saleId}</span>
            </div>
            <div className="flex justify-between">
              <span>Data:</span>
              <span>{formatDateTime(receipt.date)}</span>
            </div>
            {receipt.customerName && (
              <div className="flex justify-between">
                <span>Cliente/Mesa:</span>
                <span className="font-bold">{receipt.customerName}</span>
              </div>
            )}
          </div>

          <div className="border-b border-dashed border-slate-400 py-2">
            <div className="mb-1 flex justify-between text-[10px] font-bold uppercase text-slate-600">
              <span>Item</span>
              <span>Subtotal</span>
            </div>
            <ul className="space-y-1.5">
              {receipt.items.map((item, idx) => (
                <li key={`${item.name}-${idx}`} className="flex justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{item.name}</p>
                    <p className="text-[10px] text-slate-600 tabular-nums">
                      {item.quantity}x {formatCurrency(item.unitPrice)}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatCurrency(item.subtotal)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-1 py-2 tabular-nums">
            <div className="flex justify-between text-sm font-bold">
              <span>TOTAL</span>
              <span>{formatCurrency(receipt.total)}</span>
            </div>

            {receipt.paymentMethod && (
              <div className="flex justify-between text-[11px]">
                <span>Pagamento:</span>
                <span className="font-semibold">{receipt.paymentMethod}</span>
              </div>
            )}

            {receipt.amountReceived !== null && (
              <>
                <div className="flex justify-between text-[11px]">
                  <span>Recebido:</span>
                  <span>{formatCurrency(receipt.amountReceived)}</span>
                </div>
                <div className="flex justify-between text-xs font-bold">
                  <span>Troco:</span>
                  <span>{formatCurrency(receipt.changeAmount)}</span>
                </div>
              </>
            )}
          </div>

          <div className="border-t border-dashed border-slate-400 pt-2 text-center text-[10px] text-slate-600">
            <p className="font-semibold uppercase">{receipt.footerNotice}</p>
            <p className="mt-0.5">Obrigado pela preferência!</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
