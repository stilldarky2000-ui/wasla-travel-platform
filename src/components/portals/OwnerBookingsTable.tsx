import type { ReactElement } from 'react';
import { AlertTriangle, ArrowUpLeft, ArrowUpRight } from 'lucide-react';
import {
  getPendingAttentionInfo,
  type BookingStatus,
  type PaymentStatus,
  type PlatformBooking,
} from '../../data/platformData';

export interface OwnerBookingsTableProps {
  bookings: readonly PlatformBooking[];
  isAr: boolean;
  onOpenBooking: (booking: PlatformBooking, mode: 'ticket' | 'edit') => void;
  emptyMessage?: string;
  compact?: boolean;
}

const bookingLabels: Record<BookingStatus, { ar: string; en: string; className: string }> = {
  Pending: {
    ar: 'بانتظار التأكيد',
    en: 'Pending confirmation',
    className: 'bg-[#EE5426]/10 text-[#A63714] dark:bg-[#EE5426]/15 dark:text-[#FFAF91]',
  },
  Confirmed: {
    ar: 'مؤكد',
    en: 'Confirmed',
    className: 'bg-[#15803D]/10 text-[#166534] dark:bg-[#15803D]/15 dark:text-[#BBF7D0]',
  },
  'Driver assigned': {
    ar: 'تم تعيين السائق أو المرشد',
    en: 'Driver or guide assigned',
    className: 'bg-[#15803D]/10 text-[#166534] dark:bg-[#15803D]/15 dark:text-[#BBF7D0]',
  },
  Completed: {
    ar: 'مكتمل',
    en: 'Completed',
    className: 'bg-[#0F2233]/7 text-[#19354F] dark:bg-white/10 dark:text-[#FAF4ED]',
  },
  Cancelled: {
    ar: 'ملغي',
    en: 'Cancelled',
    className: 'bg-[#64748B]/10 text-[#475569] dark:bg-white/10 dark:text-[#CBD5E1]',
  },
  Refunded: {
    ar: 'مسترد',
    en: 'Refunded',
    className: 'bg-[#64748B]/10 text-[#475569] dark:bg-white/10 dark:text-[#CBD5E1]',
  },
  'No show': {
    ar: 'لم يحضر',
    en: 'No show',
    className: 'bg-[#DC2626]/8 text-[#B91C1C] dark:bg-[#DC2626]/15 dark:text-[#FECACA]',
  },
};

const paymentLabels: Record<PaymentStatus, { ar: string; en: string }> = {
  'Awaiting link': { ar: 'بانتظار رابط الدفع', en: 'Awaiting payment link' },
  'Link sent': { ar: 'تم إرسال رابط الدفع', en: 'Payment link sent' },
  'Paid online': { ar: 'مدفوع أونلاين', en: 'Paid online' },
  'Cash on pickup': { ar: 'كاش عند الاستلام', en: 'Cash on pickup' },
};

const fieldValue = (value: string | undefined, isAr: boolean): string =>
  value?.trim() || (isAr ? 'غير محدد' : 'Not specified');

export function OwnerBookingsTable({
  bookings,
  isAr,
  onOpenBooking,
  emptyMessage,
  compact = false,
}: OwnerBookingsTableProps): ReactElement {
  const directionIcon = isAr ? ArrowUpLeft : ArrowUpRight;
  const OpenIcon = directionIcon;

  const renderStatus = (booking: PlatformBooking) => {
    const status = bookingLabels[booking.status];
    const attention = getPendingAttentionInfo(booking);

    return (
      <div className="space-y-1.5">
        <span
          className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ${
            status?.className || 'bg-[#64748B]/10 text-[#475569] dark:text-[#CBD5E1]'
          }`}
        >
          {status ? (isAr ? status.ar : status.en) : (isAr ? 'حالة غير معروفة' : 'Unknown status')}
        </span>
        {attention.needsAttention && (
          <span className="flex items-center gap-1 text-xs font-medium text-[#A63714] dark:text-[#FFAF91]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {isAr ? 'يحتاج متابعة' : 'Needs attention'}
          </span>
        )}
      </div>
    );
  };

  const renderPayment = (status: PaymentStatus) => {
    const payment = paymentLabels[status];
    return payment
      ? (isAr ? payment.ar : payment.en)
      : (isAr ? 'حالة الدفع غير معروفة' : 'Unknown payment status');
  };

  const renderOpenButton = (booking: PlatformBooking) => (
    <button
      type="button"
      onClick={() => onOpenBooking(booking, 'ticket')}
      aria-label={`${isAr ? 'فتح الحجز' : 'Open booking'} ${booking.id}`}
      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#C8C2B8]/60 bg-white px-3 py-2 text-xs font-semibold text-[#0F2233] transition-colors hover:border-[#EE5426] hover:text-[#D9461B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EE5426] dark:border-[#334155] dark:bg-[#19354F] dark:text-[#FAF4ED] dark:hover:text-[#FFAF91]"
    >
      <span>{isAr ? 'فتح الحجز' : 'Open booking'}</span>
      <OpenIcon className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );

  if (bookings.length === 0) {
    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        role="status"
        className="px-4 py-10 text-center text-sm text-[#64748B] dark:text-[#CBD5E1]"
      >
        {emptyMessage || (isAr ? 'لا توجد حجوزات مطابقة حاليًا.' : 'No matching bookings right now.')}
      </div>
    );
  }

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="min-w-0 max-w-full">
      <div className="space-y-3 lg:hidden">
        {bookings.map((booking) => (
          <article
            key={booking.id}
            aria-label={`${isAr ? 'حجز' : 'Booking'} ${booking.id}`}
            className="min-w-0 overflow-hidden rounded-xl border border-[#C8C2B8]/45 bg-white p-4 dark:border-[#334155] dark:bg-[#19354F]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="break-all font-mono text-xs text-[#64748B] dark:text-[#CBD5E1]">
                  <bdi dir="ltr">{booking.id}</bdi>
                </div>
                <p className="mt-1 break-words text-sm font-semibold text-[#0F2233] dark:text-[#FAF4ED]" dir="auto">
                  {fieldValue(booking.guestName, isAr)}
                </p>
                {!compact && (
                  <p className="mt-0.5 break-words text-xs text-[#64748B] dark:text-[#CBD5E1]" dir="auto">
                    {fieldValue(booking.hotel, isAr)}
                  </p>
                )}
              </div>
              <div className="max-w-full">{renderStatus(booking)}</div>
            </div>

            <div className="mt-3 min-w-0">
              <p className="break-words text-sm font-medium text-[#0F2233] dark:text-[#FAF4ED]" dir="auto">
                {fieldValue(booking.tripTitle, isAr)}
              </p>
              <p className="mt-1 break-words text-xs text-[#64748B] dark:text-[#CBD5E1]" dir="auto">
                {fieldValue(booking.supplierName, isAr)}
              </p>
            </div>

            <dl className="mt-3 grid min-w-0 grid-cols-2 gap-3 border-t border-[#C8C2B8]/35 pt-3 text-xs dark:border-[#334155]">
              <div className="min-w-0">
                <dt className="text-[#64748B] dark:text-[#CBD5E1]">{isAr ? 'تاريخ الرحلة' : 'Trip date'}</dt>
                <dd className="mt-1 break-words text-[#0F2233] dark:text-[#FAF4ED]">
                  <bdi dir="ltr" className="tabular-nums">{fieldValue(booking.date, isAr)}</bdi>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[#64748B] dark:text-[#CBD5E1]">{isAr ? 'الاستلام' : 'Pickup'}</dt>
                <dd className="mt-1 break-words text-[#0F2233] dark:text-[#FAF4ED]">
                  <bdi dir="ltr" className="tabular-nums">{fieldValue(booking.pickupTime, isAr)}</bdi>
                </dd>
              </div>
            </dl>

            <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 break-words text-xs text-[#475569] dark:text-[#CBD5E1]">
                <span className="sr-only">{isAr ? 'الدفع: ' : 'Payment: '}</span>
                {renderPayment(booking.paymentStatus)}
              </p>
              {renderOpenButton(booking)}
            </div>
          </article>
        ))}
      </div>

      <div className="hidden max-w-full overflow-x-auto lg:block">
        <table className="w-full table-fixed border-collapse text-start text-xs" aria-label={isAr ? 'الحجوزات' : 'Bookings'}>
          <thead>
            <tr className="border-b border-[#C8C2B8]/45 text-[#64748B] dark:border-[#334155] dark:text-[#CBD5E1]">
              <th scope="col" className="w-[18%] px-3 py-3 text-start font-medium">{isAr ? 'الحجز والعميل' : 'Booking & guest'}</th>
              <th scope="col" className="w-[25%] px-3 py-3 text-start font-medium">{isAr ? 'الرحلة والمورد' : 'Trip & supplier'}</th>
              <th scope="col" className="w-[14%] px-3 py-3 text-start font-medium">{isAr ? 'التاريخ والاستلام' : 'Date & pickup'}</th>
              <th scope="col" className="w-[16%] px-3 py-3 text-start font-medium">{isAr ? 'الحالة' : 'Status'}</th>
              <th scope="col" className="w-[14%] px-3 py-3 text-start font-medium">{isAr ? 'الدفع' : 'Payment'}</th>
              <th scope="col" className="w-[13%] px-3 py-3 text-end font-medium"><span className="sr-only">{isAr ? 'إجراء' : 'Action'}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#C8C2B8]/35 dark:divide-[#334155]">
            {bookings.map((booking) => (
              <tr key={booking.id} className="align-top transition-colors hover:bg-[#FAF4ED]/55 dark:hover:bg-[#0F2233]/25">
                <td className={`${compact ? 'py-3' : 'py-4'} px-3`}>
                  <div className="break-all font-mono text-xs text-[#64748B] dark:text-[#CBD5E1]"><bdi dir="ltr">{booking.id}</bdi></div>
                  <p className="mt-1 break-words text-sm font-semibold text-[#0F2233] dark:text-[#FAF4ED]" dir="auto">{fieldValue(booking.guestName, isAr)}</p>
                  {!compact && <p className="mt-1 break-words text-xs text-[#64748B] dark:text-[#CBD5E1]" dir="auto">{fieldValue(booking.hotel, isAr)}</p>}
                </td>
                <td className={`${compact ? 'py-3' : 'py-4'} px-3`}>
                  <p className="break-words text-sm font-medium text-[#0F2233] dark:text-[#FAF4ED]" dir="auto">{fieldValue(booking.tripTitle, isAr)}</p>
                  <p className="mt-1 break-words text-xs text-[#64748B] dark:text-[#CBD5E1]" dir="auto">{fieldValue(booking.supplierName, isAr)}</p>
                </td>
                <td className={`${compact ? 'py-3' : 'py-4'} px-3 text-[#475569] dark:text-[#CBD5E1]`}>
                  <p className="break-words"><bdi dir="ltr" className="tabular-nums">{fieldValue(booking.date, isAr)}</bdi></p>
                  <p className="mt-1 break-words"><bdi dir="ltr" className="tabular-nums">{fieldValue(booking.pickupTime, isAr)}</bdi></p>
                </td>
                <td className={`${compact ? 'py-3' : 'py-4'} px-3`}>{renderStatus(booking)}</td>
                <td className={`${compact ? 'py-3' : 'py-4'} px-3 break-words text-[#475569] dark:text-[#CBD5E1]`}>{renderPayment(booking.paymentStatus)}</td>
                <td className={`${compact ? 'py-3' : 'py-4'} px-3 text-end`}>{renderOpenButton(booking)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
