import React, { useState } from 'react';
import { 
  UserProfile, 
  MatchConversation, 
  ModerationReport 
} from '../types';
import { storage } from '../utils/storage';
import { useTranslation } from '../utils/i18n';
import { ShieldAlert, CheckCircle2, X } from 'lucide-react';

interface VoiceReportModalProps {
  currentUser: UserProfile;
  reportedUser: UserProfile;
  conversation?: MatchConversation;
  onClose: () => void;
  onSubmitted: () => void;
}

export const VoiceReportModal: React.FC<VoiceReportModalProps> = ({
  currentUser,
  reportedUser,
  conversation,
  onClose,
  onSubmitted
}) => {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const [reason, setReason] = useState<string>('Voice does not match registration voice introduction');
  const [comments, setComments] = useState<string>('');
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const report: ModerationReport = {
      id: `rep_${Date.now()}`,
      reporterId: currentUser.id,
      reporterName: currentUser.displayName,
      targetType: 'voice_identity',
      targetId: conversation?.id || reportedUser.id,
      targetUserId: reportedUser.id,
      targetUserName: reportedUser.displayName,
      category: 'Suspicious voice',
      conversationId: conversation?.id,
      registrationVoiceUrl: reportedUser.registrationVoiceUrl,
      conversationVoiceUrl: conversation?.lastMessageText?.includes('voice') ? conversation.id : reportedUser.registrationVoiceUrl,
      reason,
      additionalComments: comments,
      createdAt: new Date().toISOString(),
      status: 'pending'
    };

    storage.addReport(report);
    setIsSuccess(true);
    setTimeout(() => {
      onSubmitted();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
          <div className="flex items-center gap-2 text-[#FF4A70] font-bold text-sm">
            <ShieldAlert size={18} />
            <span>{txText('Report Voice Identity', 'Signaler l’identité vocale')}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8A767E] hover:text-[#2D151E] text-xs cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {isSuccess ? (
          <div className="py-6 text-center space-y-2">
            <CheckCircle2 size={36} className="text-emerald-600 mx-auto" />
            <h4 className="text-sm font-bold text-[#2D151E]">{txText('Report Submitted', 'Signalement envoyé')}</h4>
            <p className="text-xs text-[#8A767E]">
              {txText(
                "The moderation team will review both voice recordings to verify this user's identity.",
                "L'équipe de modération vérifiera les deux enregistrements vocaux."
              )}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <p className="text-xs text-[#5C454F]">
              {txText('Reporting:', 'Signalement de :')} <strong className="text-[#2D151E]">{reportedUser.displayName}</strong>
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                {txText('Reason for Voice Identity Report', 'Motif du signalement vocal')}
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              >
                <option value="Voice does not match registration voice introduction">
                  {txText('Voice sounds different from registration voice', 'La voix diffère de l’introduction vocale')}
                </option>
                <option value="Voice is robotic, AI-generated, or synthesized">
                  {txText('Voice is robotic or synthetic', 'La voix semble robotique ou synthétique')}
                </option>
                <option value="Different person speaking in conversation voice notes">
                  {txText('Different person in conversation notes', 'Une autre personne parle dans les vocaux')}
                </option>
                <option value="Voice note contains harassment or threat">
                  {txText('Voice note contains harassment or threat', 'Le vocal contient du harcèlement ou des menaces')}
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                {txText('Additional Observations', 'Observations supplémentaires')}
              </label>
              <textarea
                rows={3}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder={txText(
                  'Explain why you believe the voice is unverified or misleading...',
                  'Expliquez pourquoi la voix semble suspecte...'
                )}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70] resize-none"
              />
            </div>

            <p className="text-[10px] text-[#8A767E] leading-normal">
              {txText(
                "An admin will compare this user's permanent registration voice against their conversation notes.",
                "Un administrateur comparera la voix d'inscription permanente aux messages vocaux."
              )}
            </p>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white font-extrabold text-xs shadow-md shadow-rose-500/20 transition cursor-pointer"
            >
              {txText('Submit Report for Admin Review', 'Envoyer le signalement')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
