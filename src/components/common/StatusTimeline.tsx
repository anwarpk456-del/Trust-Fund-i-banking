import React from 'react';
import { ApplicationStatus } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { Check, Clock, AlertCircle, XCircle } from 'lucide-react';

interface StatusTimelineProps {
  status: ApplicationStatus;
  rejectionReason?: string;
  moreInfoNotes?: string;
}

export const StatusTimeline: React.FC<StatusTimelineProps> = ({
  status,
  rejectionReason,
  moreInfoNotes,
}) => {
  const { language } = useLanguage();

  const isRejected = status === 'REJECTED';
  const isCancelled = status === 'CANCELLED';
  const isMoreInfo = status === 'MORE_INFORMATION_REQUIRED';

  // Determine active step index:
  // 0: SUBMITTED, 1: UNDER_VERIFICATION, 2: APPROVED, 3: DISBURSED
  let currentStepIndex = 0;
  if (status === 'SUBMITTED') currentStepIndex = 0;
  else if (status === 'UNDER_VERIFICATION' || isMoreInfo) currentStepIndex = 1;
  else if (status === 'APPROVED') currentStepIndex = 2;

  const steps = [
    {
      id: 'submitted',
      labelEn: 'Application Submitted',
      labelBn: 'আবেদন জমা দেওয়া হয়েছে',
    },
    {
      id: 'verification',
      labelEn: 'Document Verification',
      labelBn: 'কাগজপত্র যাচাইকরণ',
    },
    {
      id: 'approval',
      labelEn: 'Credit Officer Approval',
      labelBn: 'কর্মকর্তার অনুমোদন',
    },
    {
      id: 'disbursement',
      labelEn: 'Fund Disbursement',
      labelBn: 'অর্থ হস্তান্তর',
    },
  ];

  return (
    <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {language === 'bn' ? 'আবেদনের বর্তমান অগ্রগতি' : 'Application Progress'}
          </h3>
          <p className="text-xs text-slate-500">
            {language === 'bn' ? 'প্রতিটি ধাপ সতর্কতার সাথে সম্পন্ন হয়' : 'Each stage is audited by credit team'}
          </p>
        </div>
        <div className="text-right">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
              status === 'APPROVED'
                ? 'bg-emerald-100 text-emerald-800'
                : status === 'REJECTED'
                ? 'bg-red-100 text-red-800'
                : status === 'MORE_INFORMATION_REQUIRED'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-blue-100 text-blue-800'
            }`}
          >
            {status === 'APPROVED' && <Check className="w-3.5 h-3.5" />}
            {status === 'REJECTED' && <XCircle className="w-3.5 h-3.5" />}
            {status === 'MORE_INFORMATION_REQUIRED' && <AlertCircle className="w-3.5 h-3.5" />}
            {['SUBMITTED', 'UNDER_VERIFICATION'].includes(status) && <Clock className="w-3.5 h-3.5" />}
            <span>
              {language === 'bn'
                ? status === 'APPROVED'
                  ? 'অনুমোদিত'
                  : status === 'REJECTED'
                  ? 'বাতিল'
                  : status === 'MORE_INFORMATION_REQUIRED'
                  ? 'অতিরিক্ত তথ্য আবশ্যক'
                  : status === 'UNDER_VERIFICATION'
                  ? 'যাচাই চলছে'
                  : 'জমা দেওয়া হয়েছে'
                : status.replace(/_/g, ' ')}
            </span>
          </span>
        </div>
      </div>

      {/* Stepper view */}
      <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
        {steps.map((step, idx) => {
          const isPassed = currentStepIndex > idx && !isRejected;
          const isCurrent = currentStepIndex === idx && !isRejected;
          const isPending = currentStepIndex < idx;

          return (
            <div key={step.id} className="relative">
              {/* Node Icon */}
              <div
                className={`absolute -left-6 top-0.5 flex h-5 w-5 items-center justify-center rounded-full text-white text-xs ${
                  isPassed
                    ? 'bg-emerald-600'
                    : isCurrent
                    ? 'bg-blue-600 ring-4 ring-blue-100'
                    : isRejected && currentStepIndex === idx
                    ? 'bg-red-600 ring-4 ring-red-100'
                    : 'bg-slate-300'
                }`}
              >
                {isPassed ? (
                  <Check className="w-3 h-3 stroke-[3]" />
                ) : isCurrent ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                ) : isRejected && currentStepIndex === idx ? (
                  <XCircle className="w-3 h-3" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                )}
              </div>

              <div>
                <p
                  className={`text-sm font-semibold ${
                    isCurrent
                      ? 'text-blue-900 font-bold'
                      : isPassed
                      ? 'text-slate-900'
                      : 'text-slate-400'
                  }`}
                >
                  {language === 'bn' ? step.labelBn : step.labelEn}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isPassed
                    ? language === 'bn' ? '✓ সম্পন্ন হয়েছে' : '✓ Completed'
                    : isCurrent
                    ? language === 'bn' ? '● বর্তমানে চলমান' : '● In Progress'
                    : language === 'bn' ? '○ অপেক্ষমাণ' : '○ Upcoming'}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Specific Alert Banners if More Info Required or Rejected */}
      {isMoreInfo && moreInfoNotes && (
        <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
          <p className="font-bold flex items-center gap-1.5 text-amber-800">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {language === 'bn' ? 'অতিরিক্ত তথ্যের প্রয়োজন:' : 'Action Required:'}
          </p>
          <p className="mt-1 text-slate-700">{moreInfoNotes}</p>
        </div>
      )}

      {isRejected && rejectionReason && (
        <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs">
          <p className="font-bold flex items-center gap-1.5 text-red-800">
            <XCircle className="w-4 h-4 shrink-0" />
            {language === 'bn' ? 'আবেদন বাতিলের কারণ:' : 'Reason for rejection:'}
          </p>
          <p className="mt-1 text-slate-700">{rejectionReason}</p>
        </div>
      )}
    </div>
  );
};
