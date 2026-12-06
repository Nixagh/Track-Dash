import React, { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import emblemImg from '../assets/images/track_dash_emblem_1796548372777.jpg';
import wideThumbImg from '../assets/images/track_dash_thumbnail_wide_1796549064767.jpg';
import verticalPosterImg from '../assets/images/track_dash_poster_vertical_1796549065390.jpg';
import { GAME_SUBMISSION_INFO } from '../data/gameMetadata';
import { getSdkStatusSnapshot } from '../utils/ytPlayables';

interface PlayablesKitModalProps {
  open: boolean;
  onClose: () => void;
}

export const PlayablesKitModal: React.FC<PlayablesKitModalProps> = ({
  open,
  onClose,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const sdkStatus = getSdkStatusSnapshot();

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } catch {
      // Clipboard blocked in restricted frame
    }
  };

  const metadataRows = [
    { key: 'title', label: 'Game Title', value: GAME_SUBMISSION_INFO.title },
    { key: 'tagline', label: 'Tagline', value: GAME_SUBMISSION_INFO.tagline },
    {
      key: 'short',
      label: 'Short Description',
      value: GAME_SUBMISSION_INFO.shortDescription,
    },
    {
      key: 'full',
      label: 'Full Description (EN)',
      value: GAME_SUBMISSION_INFO.fullDescription,
    },
    {
      key: 'vi',
      label: 'Mô tả tiếng Việt (VI)',
      value: GAME_SUBMISSION_INFO.vietnameseSummary,
    },
    {
      key: 'category',
      label: 'Genre & Orientation',
      value: `${GAME_SUBMISSION_INFO.category} · ${GAME_SUBMISSION_INFO.orientation}`,
    },
    {
      key: 'controls',
      label: 'Controls',
      value: GAME_SUBMISSION_INFO.controls,
    },
    {
      key: 'age',
      label: 'Age Rating Guide',
      value: GAME_SUBMISSION_INFO.ageRating,
    },
  ];

  const assets = [
    {
      id: 'wide',
      label: '16:9 Banner Thumbnail',
      fileName: 'track-dash-thumbnail-16x9.jpg',
      src: wideThumbImg,
      aspectClass: 'aspect-video',
    },
    {
      id: 'poster',
      label: '3:4 Vertical Card',
      fileName: 'track-dash-poster-3x4.jpg',
      src: verticalPosterImg,
      aspectClass: 'aspect-[3/4]',
    },
    {
      id: 'icon',
      label: '1:1 Square App Icon',
      fileName: 'track-dash-icon-1x1.jpg',
      src: emblemImg,
      aspectClass: 'aspect-square',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Info and YouTube Playables Kit"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 w-full sm:max-w-3xl max-h-[90dvh] bg-[#16161B] border border-zinc-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-zinc-800 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Game Info & YouTube Playables Kit
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Thumbnails, store metadata, and ytgame SDK hooks ready for submission
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close game info modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* SDK Checklist Summary */}
          <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-zinc-200">
              YouTube Playables SDK Integration
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-400">
              <div>
                firstFrameReady():{' '}
                <span className="text-zinc-200 font-mono">
                  {sdkStatus.firstFrameSent ? 'Fired' : 'Pending'}
                </span>
              </div>
              <div>
                gameReady():{' '}
                <span className="text-zinc-200 font-mono">
                  {sdkStatus.gameReadySent ? 'Fired' : 'Pending'}
                </span>
              </div>
              <div>
                Lifecycle & Audio:{' '}
                <span className="text-zinc-200 font-mono">
                  onPause · onResume · onAudioEnabledChange
                </span>
              </div>
              <div>
                Environment:{' '}
                <span className="text-zinc-200 font-mono">
                  {sdkStatus.inPlayablesEnv
                    ? 'YouTube Playables Container'
                    : 'Standalone / Offline Mode'}
                </span>
              </div>
            </div>
          </div>

          {/* Generated Artwork & Download Links */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-white">
              Thumbnails & Store Artwork
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3 space-y-2.5"
                >
                  <div
                    className={`w-full ${asset.aspectClass} rounded-lg overflow-hidden bg-zinc-950 border border-zinc-800`}
                  >
                    <img
                      src={asset.src}
                      alt={asset.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-300 truncate">
                      {asset.label}
                    </span>
                    <a
                      href={asset.src}
                      download={asset.fileName}
                      className="min-h-[36px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-white bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Copyable Game Metadata */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-white">
              Portal Metadata & Descriptions
            </h3>
            <div className="divide-y divide-zinc-800/80 border border-zinc-800 rounded-xl bg-zinc-900/50">
              {metadataRows.map((row) => (
                <div
                  key={row.key}
                  className="p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-400">
                      {row.label}
                    </div>
                    <p className="text-sm text-zinc-100 mt-0.5 leading-relaxed">
                      {row.value}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(row.key, row.value)}
                    aria-label={`Copy ${row.label}`}
                    className="min-h-[38px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedKey === row.key ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
