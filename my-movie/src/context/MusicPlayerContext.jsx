import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ensureArray, matchId } from '../utils/musicDataUtils';
import { useContentLanguage } from './ContentLanguageContext';
import { useMusicApi } from './MusicApiContext';
import { fetchMusicById } from '../api/musicApi';
import { fetchPagedAlbums } from '../api/albumsApi';
import { useDominantColor } from '../hooks/useDominantColor';
import { useWishlist } from './WishlistContext';
import { useAuth } from './AuthContext';
import {
  createMusicListenProgressReporter,
  resolveAudioListenTarget,
} from '../utils/musicListenProgressReporter';
import { createMusicMixPlaySignal } from '../utils/musicMixPlaySignal';
import { takeMixTrack } from '../Music/YourMixes/mixPlaybackQueue';
import { albumSongToTrack, ALBUM_TRACK_ID_OFFSET } from '../utils/albumSongToTrack';
import MusicMiniPlayer from '../Music/MusicMiniPlayer/MusicMiniPlayer';
import { registerMusicPause, requestPauseVideos } from '../MiniVideo/mediaPlaybackGate';
import MusicPlayerModal from '../Music/MusicPlayerModal/MusicPlayerModal';
import { formatArtistNames } from '../pageMusic/useArtistCycle';
import { useModalHardwareBack } from '../useModalHardwareBack';
import '../pageMusic/MusicDetail.css';

const MusicPlayerContext = createContext();

const MINI_PLAYER_FORBIDDEN_PATHS = ['/shorts', '/movie', '/music/video'];

export const MusicPlayerProvider = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { contentLang } = useContentLanguage();
  const { isLoggedIn } = useAuth();
  const { allMusic, getAlbumsByCategory, allArtists, getArtistById, getRegisteredArtists } = useMusicApi();
  const topAlbums = getAlbumsByCategory('TopAlbums');
  const topAlbumsCacheRef = useRef(null);

  const resolveTopAlbums = useCallback(async () => {
    if (topAlbums?.length) return topAlbums;
    if (topAlbumsCacheRef.current?.length) return topAlbumsCacheRef.current;
    try {
      const res = await fetchPagedAlbums({ categoryNameMusic: 'TopAlbums', offset: 0, limit: 20 });
      const items = ensureArray(res?.items);
      if (items.length) topAlbumsCacheRef.current = items;
      return items;
    } catch {
      return [];
    }
  }, [topAlbums]);

  const isMiniPlayerForbidden = MINI_PLAYER_FORBIDDEN_PATHS.some(
    (p) => location.pathname === p || (p !== '/movie' && location.pathname.startsWith(p + '/'))
  ) || location.pathname.match(/^\/movie\/[^/]+$/);

  /* Faqat MusicDetail sahifasida bo'lganda prev/next navigatsiya qilsin; boshqa sahifada faqat trek o'zgaradi */
  const isOnMusicDetailPage = /^\/music\/(\d+|album\/[^/]+)$/.test(location.pathname);

  const audioRef = useRef(null);
  const prevVolumeRef = useRef(0.7);
  const lastMusicRef = useRef(null);
  const playlistRef = useRef(null);
  const mixPlaybackRef = useRef(null);
  const mixQueueMemoryRef = useRef({ signature: '', queue: [], history: [], cycleReady: false });
  const pendingNavigateRef = useRef(null);
  const pendingAutoplayRef = useRef(false);
  const tryAutoplayRef = useRef(null);
  const audioContextRef = useRef(null);
  const sourceNodeRef = useRef(null);
  const bassFilterRef = useRef(null);
  const trebleFilterRef = useRef(null);
  const analyserRef = useRef(null);
  const gainNodeRef = useRef(null);
  const listenProgressRef = useRef(null);
  const mixPlayRef = useRef(null);
  if (!listenProgressRef.current) {
    listenProgressRef.current = createMusicListenProgressReporter();
  }
  if (!mixPlayRef.current) {
    mixPlayRef.current = createMusicMixPlaySignal();
  }

  const openMixSession = (track) => {
    const target = resolveAudioListenTarget(track, ALBUM_TRACK_ID_OFFSET);
    if (target?.contentType !== 'music') {
      mixPlayRef.current.clear();
      return;
    }
    mixPlayRef.current.begin(
      target.contentId,
      listenProgressRef.current.getAccumulated()
    );
  };
  /** albumId → { songId → listenedSec } — albom bo‘ylab yig‘indi */
  const albumListenByTrackRef = useRef({});
  /** albumId → { songId → durationSec } */
  const albumTrackDurRef = useRef({});
  /** albumId → true after first ≥10s mark locally */
  const albumOpenedRef = useRef({});
  const isLoggedInRef = useRef(isLoggedIn);
  isLoggedInRef.current = isLoggedIn;
  const currentMusicRef = useRef(null);

  const [currentMusic, setCurrentMusic] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isRepeat, setIsRepeat] = useState(() => sessionStorage.getItem('musicRepeat') === 'true');
  const [isShuffle, setIsShuffle] = useState(() => sessionStorage.getItem('musicShuffle') === 'true');
  const [bass, setBass] = useState(0.5);
  const [treble, setTreble] = useState(0.5);
  const [audioGraphReady, setAudioGraphReady] = useState(false);
  const [lyricsModalOpen, setLyricsModalOpen] = useState(false);
  const [lyricsSheetOpen, setLyricsSheetOpen] = useState(false);
  const [lyricsClosing, setLyricsClosing] = useState(false);
  const [lyricsDragOffset, setLyricsDragOffset] = useState(0);
  const [lyricsDragging, setLyricsDragging] = useState(false);
  const lyricsDragStartRef = useRef(null);
  const lyricsDragOffsetRef = useRef(0);
  const lyricsModalRef = useRef(null);
  const lyricsClosingRef = useRef(false);
  const lyricsCloseTimerRef = useRef(null);
  const LYRICS_CLOSE_MS = 320;
  lyricsDragOffsetRef.current = lyricsDragOffset;
  const [playerModalOpen, setPlayerModalOpen] = useState(false);
  const [isMobileView, setIsMobileView] = useState(() => window.innerWidth <= 768);

  currentMusicRef.current = currentMusic;

  useEffect(() => {
    void listenProgressRef.current.loadConfig();
  }, []);

  // Trek almashganda: eski progress flush → yangi contentKey reset
  useEffect(() => {
    const target = resolveAudioListenTarget(currentMusic, ALBUM_TRACK_ID_OFFSET);
    if (target) {
      let restore = 0;
      if (target.contentType === 'album' && target.trackId != null) {
        const albumId = String(target.contentId);
        const songId = String(target.trackId);
        restore = albumListenByTrackRef.current[albumId]?.[songId] || 0;
      }
      listenProgressRef.current.reset(target.contentType, target.contentId, {
        restoreAccumulated: restore,
      });
      if (target.contentType === 'music') {
        mixPlayRef.current.begin(
          target.contentId,
          listenProgressRef.current.getAccumulated()
        );
      } else {
        mixPlayRef.current.clear();
      }
    } else {
      listenProgressRef.current.reset(null, null);
      mixPlayRef.current.clear();
    }

    return () => {
      if (!target?.category) return;
      const el = audioRef.current;
      const dur = el?.duration;
      const isAlbum = target.contentType === 'album';
      let trackListenedSeconds;
      let albumDurationSec;
      if (isAlbum && target.trackId != null) {
        const albumId = String(target.contentId);
        const songId = String(target.trackId);
        if (!albumListenByTrackRef.current[albumId]) {
          albumListenByTrackRef.current[albumId] = {};
        }
        const cur = listenProgressRef.current.getAccumulated();
        albumListenByTrackRef.current[albumId][songId] = Math.max(
          albumListenByTrackRef.current[albumId][songId] || 0,
          cur
        );
        trackListenedSeconds = albumListenByTrackRef.current[albumId][songId];
        if (Number.isFinite(dur) && dur > 0) {
          if (!albumTrackDurRef.current[albumId]) albumTrackDurRef.current[albumId] = {};
          albumTrackDurRef.current[albumId][songId] = Math.max(
            albumTrackDurRef.current[albumId][songId] || 0,
            dur
          );
        }
        albumDurationSec = Object.values(albumTrackDurRef.current[albumId] || {}).reduce(
          (s, n) => s + (Number(n) || 0),
          0
        );
      }
      void listenProgressRef.current.sync({
        force: true,
        isLoggedIn: isLoggedInRef.current,
        contentType: target.contentType,
        contentId: target.contentId,
        category: target.category,
        durationSec: Number.isFinite(dur) && dur > 0 ? dur : undefined,
        trackId: target.trackId,
        trackListenedSeconds,
        albumDurationSec: albumDurationSec > 0 ? albumDurationSec : undefined,
        albumAlreadyOpen: Boolean(albumOpenedRef.current[String(target.contentId)]),
      });
      if (isAlbum && (trackListenedSeconds || 0) >= 10) {
        albumOpenedRef.current[String(target.contentId)] = true;
      }
    };
  }, [currentMusic?.id, currentMusic?.albumId, currentMusic?.albumSongId, currentMusic?.categoryNameMusic]);

  const flushListenProgress = useCallback(
    async ({ force = false } = {}) => {
      const target = resolveAudioListenTarget(
        currentMusicRef.current,
        ALBUM_TRACK_ID_OFFSET
      );
      if (!target?.category) return;
      const el = audioRef.current;
      const dur = el?.duration;
      const isAlbum = target.contentType === 'album';
      let trackListenedSeconds;
      let albumDurationSec;
      if (isAlbum && target.trackId != null) {
        const albumId = String(target.contentId);
        const songId = String(target.trackId);
        if (!albumListenByTrackRef.current[albumId]) {
          albumListenByTrackRef.current[albumId] = {};
        }
        const cur = listenProgressRef.current.getAccumulated();
        albumListenByTrackRef.current[albumId][songId] = Math.max(
          albumListenByTrackRef.current[albumId][songId] || 0,
          cur
        );
        trackListenedSeconds = albumListenByTrackRef.current[albumId][songId];
        if (Number.isFinite(dur) && dur > 0) {
          if (!albumTrackDurRef.current[albumId]) albumTrackDurRef.current[albumId] = {};
          albumTrackDurRef.current[albumId][songId] = Math.max(
            albumTrackDurRef.current[albumId][songId] || 0,
            dur
          );
        }
        albumDurationSec = Object.values(albumTrackDurRef.current[albumId] || {}).reduce(
          (s, n) => s + (Number(n) || 0),
          0
        );
      }
      await listenProgressRef.current.sync({
        force,
        isLoggedIn: isLoggedInRef.current,
        contentType: target.contentType,
        contentId: target.contentId,
        category: target.category,
        durationSec: Number.isFinite(dur) && dur > 0 ? dur : undefined,
        trackId: target.trackId,
        trackListenedSeconds,
        albumDurationSec: albumDurationSec > 0 ? albumDurationSec : undefined,
        albumAlreadyOpen: Boolean(albumOpenedRef.current[String(target.contentId)]),
      });
      if (isAlbum && (trackListenedSeconds || 0) >= 10) {
        albumOpenedRef.current[String(target.contentId)] = true;
      }
    },
    []
  );

  useEffect(() => {
    const check = () => setIsMobileView(window.innerWidth <= 768);
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  /* Desktopga o'tganda modalni yopish */
  useEffect(() => {
    if (!isMobileView) setPlayerModalOpen(false);
  }, [isMobileView]);

  useEffect(() => {
    if (!isMobileView && playerModalOpen) setPlayerModalOpen(false);
  }, [isMobileView, playerModalOpen]);

  /* Lyrics modal drag + open/close animation */
  const finishLyricsClose = useCallback(() => {
    if (lyricsCloseTimerRef.current) {
      window.clearTimeout(lyricsCloseTimerRef.current);
      lyricsCloseTimerRef.current = null;
    }
    setLyricsModalOpen(false);
    setLyricsSheetOpen(false);
    setLyricsClosing(false);
    setLyricsDragging(false);
    setLyricsDragOffset(0);
    lyricsDragStartRef.current = null;
    lyricsClosingRef.current = false;
  }, []);

  const beginCloseLyricsModal = useCallback(() => {
    if (lyricsClosingRef.current) return;
    if (typeof window !== 'undefined' && window.innerWidth > 768) {
      setLyricsModalOpen(false);
      return;
    }
    lyricsClosingRef.current = true;
    lyricsDragStartRef.current = null;
    setLyricsDragging(false);
    const h = lyricsModalRef.current?.offsetHeight || Math.round(window.innerHeight * 0.5);
    setLyricsDragOffset((prev) => (prev > 0 ? Math.max(prev, h + 24) : h + 24));
    setLyricsSheetOpen(false);
    setLyricsClosing(true);
    lyricsCloseTimerRef.current = window.setTimeout(finishLyricsClose, LYRICS_CLOSE_MS);
  }, [finishLyricsClose]);

  const { releaseHistory: releaseLyricsHistory } = useModalHardwareBack({
    historyKey: 'violetMusicPlayerLyrics',
    isOpen: lyricsModalOpen && !lyricsClosing,
    onCloseFromHardware: beginCloseLyricsModal,
  });

  const closeLyricsModal = useCallback(() => {
    if (lyricsClosingRef.current) return;
    releaseLyricsHistory();
    beginCloseLyricsModal();
  }, [beginCloseLyricsModal, releaseLyricsHistory]);

  useEffect(() => {
    if (!lyricsModalOpen) {
      setLyricsSheetOpen(false);
      setLyricsClosing(false);
      return undefined;
    }
    if (typeof window !== 'undefined' && window.innerWidth > 768) {
      setLyricsSheetOpen(true);
      setLyricsDragOffset(0);
      setLyricsDragging(false);
      return undefined;
    }
    if (lyricsCloseTimerRef.current) {
      window.clearTimeout(lyricsCloseTimerRef.current);
      lyricsCloseTimerRef.current = null;
    }
    lyricsClosingRef.current = false;
    setLyricsClosing(false);
    setLyricsDragOffset(0);
    setLyricsDragging(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setLyricsSheetOpen(true));
    });
    return () => cancelAnimationFrame(id);
  }, [lyricsModalOpen]);

  useEffect(() => () => {
    if (lyricsCloseTimerRef.current) window.clearTimeout(lyricsCloseTimerRef.current);
  }, []);

  useEffect(() => {
    if (!lyricsModalOpen) return;
    const onMove = (e) => {
      if (lyricsClosingRef.current) return;
      const start = lyricsDragStartRef.current;
      if (start && e.cancelable) e.preventDefault();
      const clientY = e.touches ? e.touches[0]?.clientY : e.clientY;
      if (!start || clientY == null) return;
      const dy = clientY - start.y;
      const newOffset = Math.max(0, start.startOffset + dy);
      setLyricsDragOffset(newOffset);
    };
    const onUp = () => {
      if (lyricsClosingRef.current) return;
      lyricsDragStartRef.current = null;
      setLyricsDragging(false);
      const offset = lyricsDragOffsetRef.current;
      if (offset > 100) {
        closeLyricsModal();
      } else {
        setLyricsDragOffset(0);
      }
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onUp);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onUp);
    };
  }, [lyricsModalOpen, closeLyricsModal]);
  const { toggleWishlist, isInWishlist } = useWishlist();
  const artistLabel = currentMusic
    ? formatArtistNames(currentMusic.artistId, getArtistById) ||
      (typeof currentMusic.artist === 'string' ? currentMusic.artist.trim() : '')
    : '';
  const artist = artistLabel ? { name: artistLabel } : null;
  const dominantColor = useDominantColor(currentMusic?.img);

  const getTitle = useCallback((item) => {
    if (!item?.title) return '';
    if (typeof item.title === 'object') {
      return item.title[contentLang] || item.title.uz || item.title.ru || item.title.en || '';
    }
    return String(item.title);
  }, [contentLang]);

  const getLyricsText = useCallback((txt) => {
    if (txt == null || txt === '') return '';
    if (typeof txt === 'object') {
      const val = txt[contentLang] ?? txt.uz ?? txt.ru ?? txt.en ?? '';
      return String(val ?? '');
    }
    return String(txt);
  }, [contentLang]);

  const loadTrack = useCallback((musicId, shouldAutoplay = false) => {
    const startPlayback = (music) => {
      if (!music?.audio) return;

      setCurrentMusic(music);
      setCurrentTime(0);
      setDuration(0);
      setIsPlaying(false);
      openMixSession(music);

      const el = audioRef.current;
      if (el) {
        el.pause();
        el.autoplay = !!shouldAutoplay;
        el.src = music.audio;
        el.load();
        el.currentTime = 0;
        /* User gesture ichida darhol play() – cache’langan treklar uchun ishlaydi */
        if (shouldAutoplay) {
          const ctx = audioContextRef.current;
          if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
          el.play().then(() => {
            pendingAutoplayRef.current = false;
            setIsPlaying(true);
          }).catch(() => {
            setTimeout(() => tryAutoplayRef.current?.(), 100);
          });
        }
      }
    };

    const fromPlaylist = ensureArray(playlistRef.current).find((m) => matchId(m.id, musicId));
    const fromCatalog = fromPlaylist || ensureArray(allMusic).find((m) => matchId(m.id, musicId));
    if (fromCatalog) {
      startPlayback(fromCatalog);
      return;
    }

    fetchMusicById(musicId)
      .then((fetched) => {
        if (fetched) startPlayback(fetched);
      })
      .catch(() => {});
  }, [allMusic]);

  const tryAutoplay = useCallback(() => {
    if (!pendingAutoplayRef.current || !audioRef.current) return;
    const el = audioRef.current;
    const ctx = audioContextRef.current;
    /* AudioContext running bo‘lsa – oddiy play; suspended bo‘lsa – avval resume */
    const doPlay = () => {
      el.play()
        .then(() => {
          pendingAutoplayRef.current = false;
          setIsPlaying(true);
        })
        .catch(() => {
          /* Fallback: muted play (ba‘zi brauzerlarda ishlaydi) */
          const wasMuted = el.muted;
          el.muted = true;
          el.play()
            .then(() => {
              el.muted = wasMuted;
              pendingAutoplayRef.current = false;
              setIsPlaying(true);
            })
            .catch(() => {
              el.muted = wasMuted;
              el.play().then(() => {
                pendingAutoplayRef.current = false;
                setIsPlaying(true);
              }).catch(() => setIsPlaying(false));
            });
        });
    };
    if (ctx?.state === 'suspended') {
      ctx.resume().then(doPlay).catch(doPlay);
    } else {
      doPlay();
    }
  }, []);

  tryAutoplayRef.current = tryAutoplay;

  /** MusicDetail sahifasida bo'lim playlistini o'rnatish – prev/next shu ro'yxat bo'yicha ishlaydi */
  const setPlaylistFromPage = useCallback((playlist) => {
    playlistRef.current = Array.isArray(playlist) && playlist.length ? playlist : null;
  }, []);

  const setMixPlayback = useCallback((config) => {
    mixPlaybackRef.current = config && (config.repeat || config.shuffle) ? config : null;
  }, []);

  const handleCanPlay = useCallback(() => {
    if (pendingAutoplayRef.current && audioRef.current) {
      tryAutoplay();
    }
  }, [tryAutoplay]);

  const loadAndPlayTrack = useCallback((musicId, options = {}) => {
    const { autoplay = false, syncMusicDetail = false, playlist } = options;
    pendingAutoplayRef.current = !!autoplay;
    /* playlist uzatilsa o'rnatamiz, undef bo'lsa mavjud playlistRef ni saqlaymiz (bo'lim ro'yxati) */
    if (playlist !== undefined) {
      playlistRef.current = Array.isArray(playlist) ? playlist : null;
    }

    const doAutoplay = () => {
      loadTrack(musicId, autoplay);
      tryAutoplay();
      for (let i = 0; i <= 50; i++) {
        setTimeout(() => {
          if (pendingAutoplayRef.current && audioRef.current) tryAutoplay();
        }, i * 100);
      }
    };
    /* Suspended bo'lsa avval resume – ovoz chiqishi uchun majburiy */
    const run = () => {
      if (autoplay && audioContextRef.current?.state === 'suspended') {
        audioContextRef.current.resume().then(doAutoplay).catch(doAutoplay);
      } else {
        doAutoplay();
      }
    };
    run();
    if (syncMusicDetail) {
      const currentPathId = location.pathname.replace(/^\/music\//, '').replace(/\/.*$/, '') || '';
      if (currentPathId !== String(musicId)) {
        const keepModal = window.innerWidth <= 768;
        const search = typeof window !== 'undefined' ? (window.location.search || '') : '';
        /* Navigatsiyani currentMusic yangilangandan KEYIN bajarish – useEffect orqali, oldinga bosganda player yo'qolmasin */
        pendingNavigateRef.current = { musicId, keepModal, search };
      }
    }
  }, [loadTrack, location.pathname, location.search, navigate, tryAutoplay]);

  const playMixStep = useCallback((direction, autoplay) => {
    const music = currentMusicRef.current;
    if (!music) return false;
    const track = takeMixTrack(mixPlaybackRef.current, mixQueueMemoryRef.current, music.id, direction);
    if (track === undefined) return false;
    if (!track) return true;
    loadAndPlayTrack(track.id, {
      autoplay,
      syncMusicDetail: isOnMusicDetailPage,
      playlist: playlistRef.current || undefined,
    });
    return true;
  }, [isOnMusicDetailPage, loadAndPlayTrack]);

  /* currentMusic yangilangandan keyin navigatsiya – oldinga bosganda player va rang yo'qolmasin */
  useEffect(() => {
    const pending = pendingNavigateRef.current;
    if (!pending || !currentMusic) return;
    if (!matchId(currentMusic.id, pending.musicId)) return;
    pendingNavigateRef.current = null;
    const search = typeof window !== 'undefined' ? (window.location.search || '') : '';
    navigate(`/music/${pending.musicId}${search || pending.search || ''}`, {
      state: { keepModalOpen: pending.keepModal, syncFromPlayer: true },
    });
  }, [currentMusic, navigate]);

  const loadTrackByTrack = useCallback((track, shouldAutoplay = false) => {
    if (!track?.audio) return;

    setCurrentMusic(track);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    openMixSession(track);

    const el = audioRef.current;
    if (el) {
      el.pause();
      el.autoplay = !!shouldAutoplay;
      el.src = track.audio;
      el.load();
      el.currentTime = 0;
      if (shouldAutoplay) {
        const ctx = audioContextRef.current;
        if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
        el.play().then(() => {
          pendingAutoplayRef.current = false;
          setIsPlaying(true);
        }).catch(() => {
          setTimeout(() => tryAutoplayRef.current?.(), 100);
        });
      }
    }
  }, []);

  const loadAndPlayTrackByTrack = useCallback((track, options = {}) => {
    const { autoplay = false, playlist = null } = options;
    pendingAutoplayRef.current = !!autoplay;
    playlistRef.current = Array.isArray(playlist) ? playlist : null;

    const doAutoplay = () => {
      loadTrackByTrack(track, autoplay);
      tryAutoplay();
      for (let i = 0; i <= 50; i++) {
        setTimeout(() => {
          if (pendingAutoplayRef.current && audioRef.current) tryAutoplay();
        }, i * 100);
      }
    };
    const run = () => {
      if (autoplay && audioContextRef.current?.state === 'suspended') {
        audioContextRef.current.resume().then(doAutoplay).catch(doAutoplay);
      } else {
        doAutoplay();
      }
    };
    run();
  }, [loadTrackByTrack, tryAutoplay]);

  /* Takroriy navigatsiya useEffect olib tashlandi – faqat yuqoridagi bitta useEffect qoldi */
  const seek = useCallback((time) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, time);
    setCurrentTime(audioRef.current.currentTime);
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (!currentMusic?.audio || !el) return;
    try {
      const ctx = audioContextRef.current || new (window.AudioContext || window.webkitAudioContext)();
      if (!audioContextRef.current) audioContextRef.current = ctx;
      if (!sourceNodeRef.current) {
        const source = ctx.createMediaElementSource(el);
        sourceNodeRef.current = source;
        const bassFilter = ctx.createBiquadFilter();
        bassFilter.type = 'lowshelf';
        bassFilter.frequency.value = 150;
        bassFilter.gain.value = (bass - 0.5) * 24;
        bassFilterRef.current = bassFilter;
        const trebleFilter = ctx.createBiquadFilter();
        trebleFilter.type = 'highshelf';
        trebleFilter.frequency.value = 3000;
        trebleFilter.gain.value = (treble - 0.5) * 24;
        trebleFilterRef.current = trebleFilter;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.7;
        analyserRef.current = analyser;
        const gainNode = ctx.createGain();
        gainNode.gain.value = 1;
        gainNodeRef.current = gainNode;
        source.connect(bassFilter);
        bassFilter.connect(trebleFilter);
        trebleFilter.connect(analyser);
        analyser.connect(gainNode);
        gainNode.connect(ctx.destination);
        setAudioGraphReady(true);
      }
    } catch (e) {
      console.warn('Web Audio API not available:', e);
    }
  }, [currentMusic?.id, currentMusic?.audio]);

  useEffect(() => {
    if (bassFilterRef.current) {
      bassFilterRef.current.gain.value = (bass - 0.5) * 24;
    }
    if (trebleFilterRef.current) {
      trebleFilterRef.current.gain.value = (treble - 0.5) * 24;
    }
  }, [bass, treble]);

  const togglePlay = useCallback(() => {
    if (!audioRef.current) return;
    if (audioContextRef.current?.state === 'suspended') {
      audioContextRef.current.resume();
    }
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
      void flushListenProgress({ force: true });
    } else {
      audioRef.current.play().catch(() => setIsPlaying(false));
      setIsPlaying(true);
    }
  }, [isPlaying, flushListenProgress]);

  const handleTimeUpdate = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    setCurrentTime(el.currentTime);
    listenProgressRef.current.accumulate({
      isPlaying: !el.paused && !el.ended,
      playbackRate: el.playbackRate || 1,
    });
    const mixTarget = resolveAudioListenTarget(
      currentMusicRef.current,
      ALBUM_TRACK_ID_OFFSET
    );
    if (mixTarget?.contentType === 'music') {
      mixPlayRef.current.note({
        isLoggedIn: isLoggedInRef.current,
        currentTime: el.currentTime,
        durationSec: el.duration,
        isPlaying: !el.paused && !el.ended,
        genre: String(currentMusicRef.current?.genre || '').trim(),
      });
    }
    void flushListenProgress();
  }, [flushListenProgress]);

  const handleLoadedMetadata = useCallback(() => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const handlePlaying = useCallback(() => {
    setIsPlaying(true);
    pendingAutoplayRef.current = false;
  }, []);

  /* Faqat MusicDetail sahifasida bo'lganda prev/next navigatsiya qilsin – boshqa sahifada mini playerdan bosilsa yo‘naltirmaslik */

  const handleEnded = useCallback(() => {
    const music = currentMusic;
    if (!music) return;

    void flushListenProgress({ force: true });

    if (playMixStep('next', true)) return;

    if (isRepeat) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
      openMixSession(music);
      setIsPlaying(true);
    } else {
      const list = playlistRef.current?.length ? playlistRef.current : allMusic;
      if (!list?.length) return;
      const isAlbumPlaylist = list.length && list[0]?.albumId != null;
      const syncDetail = isAlbumPlaylist ? !playlistRef.current?.length : isOnMusicDetailPage;
      const idx = list.findIndex((m) => m.id === music.id);
      const isLastTrackOfAlbum = isAlbumPlaylist && idx === list.length - 1;

      /* Oxirgi qo'shiq tugaganda keyingi albomga o'tish */
      if (isLastTrackOfAlbum && music.albumId) {
        if (topAlbums.length) {
          const currentAlbumIndex = topAlbums.findIndex((a) => a.id === music.albumId);
          const nextAlbumIndex = currentAlbumIndex >= 0 ? currentAlbumIndex + 1 : 0;
          const nextAlbum = topAlbums[nextAlbumIndex] ?? topAlbums[0];
          if (nextAlbum?.songs?.length) {
            const firstSong = nextAlbum.songs[0];
            const track = albumSongToTrack(nextAlbum, firstSong);
            const playlist = nextAlbum.songs.map((s) => albumSongToTrack(nextAlbum, s));
            navigate(`/music/album/${nextAlbum.id}`);
            loadAndPlayTrackByTrack(track, { autoplay: true, playlist });
            return;
          }
        } else {
          resolveTopAlbums().then((albums) => {
            if (!albums?.length) return;
            const currentAlbumIndex = albums.findIndex((a) => a.id === music.albumId);
            const nextAlbumIndex = currentAlbumIndex >= 0 ? currentAlbumIndex + 1 : 0;
            const nextAlbum = albums[nextAlbumIndex] ?? albums[0];
            if (nextAlbum?.songs?.length) {
              const firstSong = nextAlbum.songs[0];
              const track = albumSongToTrack(nextAlbum, firstSong);
              const playlist = nextAlbum.songs.map((s) => albumSongToTrack(nextAlbum, s));
              navigate(`/music/album/${nextAlbum.id}`);
              loadAndPlayTrackByTrack(track, { autoplay: true, playlist });
            }
          });
          return;
        }
      }

      if (isShuffle) {
        const others = list.filter((m) => m.id !== music.id);
        const rand = others[Math.floor(Math.random() * others.length)] || list[0];
        if (isAlbumPlaylist) {
          loadAndPlayTrackByTrack(rand, { autoplay: true, playlist: list });
        } else {
          loadAndPlayTrack(rand.id, { autoplay: true, syncMusicDetail: syncDetail, playlist: playlistRef.current || undefined });
        }
      } else {
        const nextIdx = idx >= list.length - 1 ? 0 : idx + 1;
        const next = list[nextIdx];
        if (isAlbumPlaylist) {
          loadAndPlayTrackByTrack(next, { autoplay: true, playlist: list });
        } else {
          loadAndPlayTrack(next.id, { autoplay: true, syncMusicDetail: syncDetail, playlist: playlistRef.current || undefined });
        }
      }
    }
  }, [currentMusic, isRepeat, isShuffle, loadAndPlayTrack, loadAndPlayTrackByTrack, navigate, isOnMusicDetailPage, allMusic, topAlbums, flushListenProgress, playMixStep]);

  const handlePrevTrack = useCallback(() => {
    if (!currentMusic) return;
    if (playMixStep('prev', isPlaying)) return;
    const list = playlistRef.current?.length ? playlistRef.current : allMusic;
    if (!list?.length) return;
    const isAlbumPlaylist = list.length && list[0]?.albumId != null;
    const syncDetail = isAlbumPlaylist ? !playlistRef.current?.length : isOnMusicDetailPage;
    if (isShuffle) {
      const others = list.filter((m) => m.id !== currentMusic.id);
      const rand = others[Math.floor(Math.random() * others.length)] || list[0];
      if (isAlbumPlaylist) {
        loadAndPlayTrackByTrack(rand, { autoplay: isPlaying, playlist: list });
      } else {
        loadAndPlayTrack(rand.id, { autoplay: isPlaying, syncMusicDetail: syncDetail, playlist: playlistRef.current || undefined });
      }
    } else {
      const idx = list.findIndex((m) => m.id === currentMusic.id);
      const prevIdx = idx <= 0 ? list.length - 1 : idx - 1;
      const prev = list[prevIdx];
      if (isAlbumPlaylist) {
        loadAndPlayTrackByTrack(prev, { autoplay: isPlaying, playlist: list });
      } else {
        loadAndPlayTrack(prev.id, { autoplay: isPlaying, syncMusicDetail: syncDetail, playlist: playlistRef.current || undefined });
      }
    }
  }, [currentMusic, isPlaying, isShuffle, loadAndPlayTrack, loadAndPlayTrackByTrack, isOnMusicDetailPage, allMusic, playMixStep]);

  const handleNextTrack = useCallback(() => {
    if (!currentMusic) return;
    if (playMixStep('next', isPlaying)) return;
    const list = playlistRef.current?.length ? playlistRef.current : allMusic;
    if (!list?.length) return;
    const isAlbumPlaylist = list.length && list[0]?.albumId != null;
    const syncDetail = isAlbumPlaylist ? !playlistRef.current?.length : isOnMusicDetailPage;
    const idx = list.findIndex((m) => m.id === currentMusic.id);
    const isLastTrackOfAlbum = isAlbumPlaylist && idx === list.length - 1;

    /* Oxirgi qo'shiqda oldinga bossa keyingi albomga o'tish */
    const albumIdForNext = currentMusic?.albumId ?? list[0]?.albumId;
    if (isLastTrackOfAlbum && albumIdForNext) {
      if (topAlbums.length) {
        const currentAlbumIndex = topAlbums.findIndex((a) => a.id === albumIdForNext);
        const nextAlbumIndex = currentAlbumIndex >= 0 ? currentAlbumIndex + 1 : 0;
        const nextAlbum = topAlbums[nextAlbumIndex] ?? topAlbums[0];
        if (nextAlbum?.songs?.length) {
          const firstSong = nextAlbum.songs[0];
          const track = albumSongToTrack(nextAlbum, firstSong);
          const playlist = nextAlbum.songs.map((s) => albumSongToTrack(nextAlbum, s));
          navigate(`/music/album/${nextAlbum.id}`);
          loadAndPlayTrackByTrack(track, { autoplay: true, playlist });
          return;
        }
      } else {
        resolveTopAlbums().then((albums) => {
          if (!albums?.length) return;
          const currentAlbumIndex = albums.findIndex((a) => a.id === albumIdForNext);
          const nextAlbumIndex = currentAlbumIndex >= 0 ? currentAlbumIndex + 1 : 0;
          const nextAlbum = albums[nextAlbumIndex] ?? albums[0];
          if (nextAlbum?.songs?.length) {
            const firstSong = nextAlbum.songs[0];
            const track = albumSongToTrack(nextAlbum, firstSong);
            const playlist = nextAlbum.songs.map((s) => albumSongToTrack(nextAlbum, s));
            navigate(`/music/album/${nextAlbum.id}`);
            loadAndPlayTrackByTrack(track, { autoplay: true, playlist });
          }
        });
        return;
      }
    }

    if (isShuffle) {
      const others = list.filter((m) => m.id !== currentMusic.id);
      const rand = others[Math.floor(Math.random() * others.length)] || list[0];
      if (isAlbumPlaylist) {
        loadAndPlayTrackByTrack(rand, { autoplay: isPlaying, playlist: list });
      } else {
        loadAndPlayTrack(rand.id, { autoplay: isPlaying, syncMusicDetail: syncDetail, playlist: playlistRef.current || undefined });
      }
    } else {
      const nextIdx = idx >= list.length - 1 ? 0 : idx + 1;
      const next = list[nextIdx];
      if (isAlbumPlaylist) {
        loadAndPlayTrackByTrack(next, { autoplay: isPlaying, playlist: list });
      } else {
        loadAndPlayTrack(next.id, { autoplay: isPlaying, syncMusicDetail: syncDetail, playlist: playlistRef.current || undefined });
      }
    }
  }, [currentMusic, isPlaying, isShuffle, loadAndPlayTrack, loadAndPlayTrackByTrack, navigate, isOnMusicDetailPage, allMusic, playMixStep]);

  const toggleRepeat = useCallback(() => {
    const next = !isRepeat;
    setIsRepeat(next);
    sessionStorage.setItem('musicRepeat', String(next));
  }, [isRepeat]);

  const toggleShuffle = useCallback(() => {
    const next = !isShuffle;
    setIsShuffle(next);
    sessionStorage.setItem('musicShuffle', String(next));
  }, [isShuffle]);

  const handleProgressClick = useCallback((e) => {
    if (!audioRef.current || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    audioRef.current.currentTime = x * duration;
  }, [duration]);

  const handleVolumeChange = useCallback((e) => {
    const v = parseFloat(e.target.value);
    setVolume(v);
    setIsMuted(false);
    if (audioRef.current) {
      audioRef.current.volume = v;
      audioRef.current.muted = false;
    }
  }, []);

  const handleVolumeIconClick = useCallback(() => {
    if (!audioRef.current) return;
    if (isMuted) {
      audioRef.current.muted = false;
      audioRef.current.volume = prevVolumeRef.current;
      setVolume(prevVolumeRef.current);
      setIsMuted(false);
    } else {
      prevVolumeRef.current = volume;
      audioRef.current.muted = true;
      setIsMuted(true);
    }
  }, [isMuted, volume]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const showMiniPlayer = (isPlaying || (currentTime > 0 && duration > 0)) && currentMusic;
  const showMiniPlayerUI = showMiniPlayer && !isMiniPlayerForbidden;

  useEffect(() => {
    if (currentMusic) lastMusicRef.current = currentMusic;
  }, [currentMusic]);

  const displayMusicForModal = currentMusic || lastMusicRef.current;

  useEffect(() => registerMusicPause(() => {
    const el = audioRef.current;
    if (!el || el.paused) return;
    el.pause();
    setIsPlaying(false);
    void flushListenProgress({ force: true });
  }), [flushListenProgress]);

  useEffect(() => {
    if (isPlaying) requestPauseVideos();
  }, [isPlaying]);

  /* Taqiqlangan sahifalarga kirganda musiqa avtomatik pauza */
  useEffect(() => {
    if (isMiniPlayerForbidden && isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, [isMiniPlayerForbidden, isPlaying]);

  useEffect(() => {
    if (showMiniPlayerUI) {
      document.body.classList.add('mini-player-visible');
    } else {
      document.body.classList.remove('mini-player-visible');
    }
    return () => document.body.classList.remove('mini-player-visible');
  }, [showMiniPlayerUI]);

  const handleMiniPlayerRowClick = useCallback(() => {
    if (!currentMusic) return;
    const isMobile = window.innerWidth <= 768;
    if (isMobile) {
      setPlayerModalOpen(true);
    } else {
      if (currentMusic.albumId) {
        navigate(`/music/album/${currentMusic.albumId}`, { state: { keepModalOpen: false } });
      } else {
        navigate(`/music/${currentMusic.id}${location.search || ''}`, { state: { keepModalOpen: false } });
      }
    }
  }, [currentMusic, location.search, navigate]);

  const handleLyricsClick = useCallback(() => {
    if (!currentMusic) return;
    if (currentMusic.lyricsText && getLyricsText(currentMusic.lyricsText)?.trim()) {
      setLyricsModalOpen(true);
    } else {
      navigate(`/music/${currentMusic.id}${location.search || ''}`, { state: { openLyrics: true } });
    }
  }, [currentMusic, getLyricsText, location.search, navigate]);

  const value = {
    currentMusic,
    artist,
    dominantColor,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isRepeat,
    isShuffle,
    bass,
    treble,
    audioGraphReady,
    audioRef,
    analyserRef,
    bassFilterRef,
    trebleFilterRef,
    getTitle,
    getLyricsText,
    loadTrack,
    loadAndPlayTrack,
    loadTrackByTrack,
    loadAndPlayTrackByTrack,
    seek,
    togglePlay,
    setBass,
    setTreble,
    handleProgressClick,
    handleVolumeChange,
    handleVolumeIconClick,
    handlePrevTrack,
    handleNextTrack,
    toggleRepeat,
    toggleShuffle,
    playerModalOpen,
    setPlayerModalOpen,
    setPlaylistFromPage,
    setMixPlayback,
  };

  return (
    <MusicPlayerContext.Provider value={value}>
      {children}
      {currentMusic && (
        <>
          <audio
            ref={audioRef}
            src={currentMusic.audio}
            preload="auto"
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onLoadedData={handleCanPlay}
            onCanPlay={handleCanPlay}
            onCanPlayThrough={handleCanPlay}
            onPlaying={handlePlaying}
            onEnded={handleEnded}
            onError={() => setIsPlaying(false)}
            style={{ display: 'none' }}
          />
          {showMiniPlayerUI && (
            <MusicMiniPlayer
              music={currentMusic}
              artist={artist}
              dominantColor={dominantColor}
              getTitle={getTitle}
              getLyricsText={getLyricsText}
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              isMuted={isMuted}
              isRepeat={isRepeat}
              isShuffle={isShuffle}
              onProgressClick={handleProgressClick}
              onVolumeChange={handleVolumeChange}
              onVolumeIconClick={handleVolumeIconClick}
              onTogglePlay={togglePlay}
              onPrevTrack={handlePrevTrack}
              onNextTrack={handleNextTrack}
              onToggleShuffle={toggleShuffle}
              onToggleRepeat={toggleRepeat}
              onRowClick={isMobileView ? handleMiniPlayerRowClick : undefined}
              onLyricsClick={handleLyricsClick}
            />
          )}
          {lyricsModalOpen && currentMusic?.lyricsText && getLyricsText(currentMusic.lyricsText)?.trim() && (
            <div
              className={[
                'music-detail-lyrics-modal-overlay',
                lyricsSheetOpen && !lyricsClosing ? 'music-detail-lyrics-modal-overlay--open' : '',
                lyricsClosing ? 'music-detail-lyrics-modal-overlay--closing' : '',
              ].filter(Boolean).join(' ')}
              onClick={closeLyricsModal}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Escape' && closeLyricsModal()}
              aria-label="Lyrics modali"
            >
              <div
                ref={lyricsModalRef}
                className={[
                  'music-detail-lyrics-modal',
                  lyricsDragging ? 'dragging' : '',
                  lyricsSheetOpen && !lyricsClosing ? 'music-detail-lyrics-modal--open' : '',
                  lyricsClosing ? 'music-detail-lyrics-modal--closing' : '',
                ].filter(Boolean).join(' ')}
                onClick={(e) => e.stopPropagation()}
                style={lyricsDragOffset ? { transform: `translateY(${lyricsDragOffset}px)` } : undefined}
                onPointerDown={(e) => {
                  if (lyricsClosingRef.current) return;
                  if (e.target.closest('.music-detail-lyrics-modal-back')) return;
                  if (e.target.closest('.music-detail-lyrics-modal-header')) {
                    lyricsDragStartRef.current = { y: e.clientY, startOffset: lyricsDragOffset };
                    setLyricsDragging(true);
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  }
                }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="lyrics-modal-title"
              >
                <div className="music-detail-lyrics-modal-header">
                  <div className="music-detail-lyrics-modal-handle" aria-hidden="true">
                    <span className="music-detail-lyrics-modal-handle-bar" />
                  </div>
                  <button
                    type="button"
                    className="music-detail-lyrics-modal-back"
                    onClick={closeLyricsModal}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label="Orqaga"
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
                    </svg>
                  </button>
                  <h3 id="lyrics-modal-title" className="music-detail-lyrics-modal-title">Lyrics</h3>
                </div>
                <div className="music-detail-lyrics-modal-content">
                  {(getLyricsText(currentMusic.lyricsText) || '').split('\n').map((line, i) => (
                    <p key={i} className="music-detail-lyrics-modal-line">{line}</p>
                  ))}
                </div>
              </div>
            </div>
          )}
          {playerModalOpen && displayMusicForModal && !isMiniPlayerForbidden && isMobileView && (
            <MusicPlayerModal
              key="music-player-modal"
              isOpen={playerModalOpen}
              onClose={() => setPlayerModalOpen(false)}
              music={displayMusicForModal}
              artist={artist}
              dominantColor={dominantColor}
              getTitle={getTitle}
              getLyricsText={getLyricsText}
              trendList={playlistRef.current?.length ? playlistRef.current : allMusic}
              analyserRef={analyserRef}
              audioGraphReady={audioGraphReady}
              artists={allArtists?.length ? allArtists : (getRegisteredArtists ? getRegisteredArtists() : [])}
              onTrackSelect={(item) => loadAndPlayTrack(item.id, { autoplay: true, syncMusicDetail: true })}
              toggleWishlist={toggleWishlist}
              isInWishlist={isInWishlist}
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              isMuted={isMuted}
              isRepeat={isRepeat}
              isShuffle={isShuffle}
              bass={bass}
              treble={treble}
              onBassChange={setBass}
              onTrebleChange={setTreble}
              onTogglePlay={togglePlay}
              onPrevTrack={handlePrevTrack}
              onNextTrack={handleNextTrack}
              onToggleRepeat={toggleRepeat}
              onToggleShuffle={toggleShuffle}
              onProgressClick={handleProgressClick}
              onVolumeChange={handleVolumeChange}
              onVolumeIconClick={handleVolumeIconClick}
              onLyricsClick={() => {
                setPlayerModalOpen(false);
                setLyricsModalOpen(true);
              }}
            />
          )}
        </>
      )}
    </MusicPlayerContext.Provider>
  );
};

export const useMusicPlayer = () => {
  const ctx = useContext(MusicPlayerContext);
  if (!ctx) {
    throw new Error('useMusicPlayer must be used within MusicPlayerProvider');
  }
  return ctx;
};

