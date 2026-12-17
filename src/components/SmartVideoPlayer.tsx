import React, { useEffect, useState } from 'react';
import { AlertCircle, Film, Loader2 } from 'lucide-react';
import { loadCloudVideoObjectUrl } from '../lib/cloudVideo';
import {
  getSafeYouTubeEmbedUrl,
  isCloudVideoRef,
  isLegacyEphemeralUploadUrl,
} from '../lib/media';

interface SmartVideoPlayerProps {
  src: string;
  poster?: string;
  title?: string;
  className?: string;
  isAdminPreview?: boolean;
}

export const SmartVideoPlayer: React.FC<SmartVideoPlayerProps> = ({
  src,
  poster,
  title = 'UMR PERFUME Video',
  className = 'h-full w-full object-cover',
  isAdminPreview = false,
}) => {
  const cleanSrc = src.trim();
  const ytEmbed = getSafeYouTubeEmbedUrl(cleanSrc);
  const isCloud = isCloudVideoRef(cleanSrc);

  const [resolvedUrl, setResolvedUrl] = useState<string>(isCloud ? '' : cleanSrc);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(isCloud);
  const [videoError, setVideoError] = useState<string>('');

  useEffect(() => {
    setVideoError('');
    if (ytEmbed) {
      setLoadingCloud(false);
      setResolvedUrl('');
      return;
    }

    if (!isCloud) {
      setLoadingCloud(false);
      setResolvedUrl(cleanSrc);
      return;
    }

    let cancelled = false;
    setLoadingCloud(true);
    loadCloudVideoObjectUrl(cleanSrc)
      .then((objUrl) => {
        if (!cancelled) {
          setResolvedUrl(objUrl);
          setLoadingCloud(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingCloud(false);
          setVideoError(
            isAdminPreview
              ? 'Could not load cloud video. Please re-upload and save.'
              : 'Video preview unavailable right now.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cleanSrc, isCloud, ytEmbed, isAdminPreview]);

  if (ytEmbed) {
    return (
      <iframe
        src={ytEmbed}
        title={title}
        className="h-full w-full border-0 bg-black"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    );
  }

  if (loadingCloud) {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-[#080708] text-[#E6C453]">
        {poster && (
          <img
            src={poster}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div className="relative z-10 flex flex-col items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#080708]/85 px-4 py-3 backdrop-blur-xs">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-xs font-medium text-[#FAF6EE]">Loading luxury reel...</span>
        </div>
      </div>
    );
  }

  if (videoError || !resolvedUrl) {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-[#080708] p-4 text-center">
        {poster && (
          <img
            src={poster}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
        )}
        <div className="relative z-10 max-w-xs rounded-xl border border-[#D4AF37]/30 bg-[#121011]/90 p-3.5 text-xs text-[#FAF6EE]">
          <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E6C453]">
            {isAdminPreview ? <AlertCircle className="h-4 w-4" /> : <Film className="h-4 w-4" />}
          </div>
          <p className="font-medium text-[#FAF6EE]">
            {videoError || 'Video unavailable'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <video
      key={resolvedUrl}
      src={resolvedUrl}
      poster={poster}
      controls
      playsInline
      preload="metadata"
      onError={() => {
        if (isLegacyEphemeralUploadUrl(cleanSrc)) {
          setVideoError(
            isAdminPreview
              ? 'Old temporary video expired after server update — please re-upload once to save permanently in cloud.'
              : 'Campaign video is updating — check back soon.'
          );
        } else {
          setVideoError(
            isAdminPreview
              ? 'Video format or link could not play here. Try MP4/WebM upload or a YouTube link.'
              : 'Video preview unavailable on this browser.'
          );
        }
      }}
      className={className}
    />
  );
};
