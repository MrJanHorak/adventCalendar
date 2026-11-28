'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { getThemeStyles, getButtonStyles } from '@/lib/themes';
import { isSafeWebUrl, isSafeVideoUrl } from '@/lib/safe-urls';
import { entryFontStack } from '@/lib/fonts';
import EntryContent from '@/components/EntryContent';
import SnowfallDecoration from '@/components/decorations/SnowfallDecoration';
import LightsDecoration from '@/components/decorations/LightsDecoration';
import GlowDecoration from '@/components/decorations/GlowDecoration';
import ConfettiDecoration from '@/components/decorations/ConfettiDecoration';
import StarsDecoration from '@/components/decorations/StarsDecoration';
import CandleDecoration from '@/components/decorations/CandleDecoration';
import AuroraDecoration from '@/components/decorations/AuroraDecoration';
import RibbonsDecoration from '@/components/decorations/RibbonsDecoration';

type EntryType = 'TEXT' | 'POEM' | 'IMAGE' | 'VIDEO';

interface CalendarEntry {
  id: string;
  day: number;
  title: string;
  content: string | null;
  contentFormat?: 'plain' | 'markdown';
  imageUrl: string | null;
  videoUrl: string | null;
  linkUrl: string | null;
  linkText: string | null;
  type: EntryType; // retained for backward compatibility
  isPoem?: boolean;
  fontFamily?: string;
  fontSize?: string;
  textColor?: string;
  backgroundColor?: string;
  textAlign?: string;
  verticalAlign?: string;
  borderColor?: string;
  borderWidth?: string;
  borderStyle?: string;
  borderRadius?: string;
  padding?: string;
  boxShadow?: string;
  backgroundGradientEnabled?: boolean;
  backgroundGradientColor2?: string;
  borderGradientEnabled?: boolean;
  borderGradientColor2?: string;
  decorationEnabled?: boolean;
  decorationType?:
    | 'SNOW'
    | 'LIGHTS'
    | 'GLOW'
    | 'CONFETTI'
    | 'STARS'
    | 'CANDLE'
    | 'AURORA'
    | 'RIBBONS';
  decorationOptions?: {
    // Snow, Confetti
    density?: number;
    speed?: number;
    // Lights
    brightness?: number;
    colors?: string[];
    // Glow
    color?: string;
    intensity?: number;
    pulse?: boolean;
    // Stars
    size?: number;
    twinkleSpeed?: number;
    // Candle, Ribbons
    count?: number;
    flameColor?: string;
  } | null;
}

interface Calendar {
  id: string;
  title: string;
  description: string | null;
  shareId: string;
  seasonYear: number;
  timeZone: string;
  signedIn: boolean;
  isOwnerPreview: boolean;
  entries: { day: number; available: boolean }[];
  user: {
    name: string | null;
  };
  theme?: string;
  backgroundColor?: string;
  backgroundPattern?: string;
  primaryColor?: string;
  secondaryColor?: string;
  textColor?: string;
  snowflakesEnabled?: boolean;
  customDecoration?: string;
  buttonStyle?: string;
  buttonPrimaryColor?: string;
  buttonSecondaryColor?: string;
  dateButtonStyle?: string;
  datePrimaryColor?: string;
  dateSecondaryColor?: string;
  dateTextColor?: string;
  dateOpenedPrimaryColor?: string;
  dateOpenedSecondaryColor?: string;
  dateUnavailableColor?: string;
  dateBorderRadius?: string;
}

interface OpenedDoor {
  day: number;
  openedAt: string;
}

export default function SharedCalendar({
  params,
}: {
  params: Promise<{ shareId: string }>;
}) {
  const searchParams = useSearchParams();
  const ownerPreview = searchParams.get('ownerPreview') === '1';
  const [resolvedParams, setResolvedParams] = useState<{
    shareId: string;
  } | null>(null);
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [openedDoors, setOpenedDoors] = useState<OpenedDoor[]>([]);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedEntry, setSelectedEntry] = useState<CalendarEntry | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const isOwner = calendar?.isOwnerPreview ?? false;

  useEffect(() => {
    if (!selectedEntry) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button, a[href], iframe, [tabindex]:not([tabindex="-1"])') ?? []);
    focusable()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setSelectedDay(null); setSelectedEntry(null); }
      if (event.key === 'Tab') {
        const items = focusable();
        if (!items.length) { event.preventDefault(); return; }
        if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items[items.length - 1].focus(); }
        else if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0].focus(); }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); previous?.focus(); };
  }, [selectedEntry]);

  useEffect(() => {
    params.then(setResolvedParams);
  }, [params]);

  useEffect(() => {
    const loadData = async () => {
      if (!resolvedParams) return;

      try {
        const response = await fetch(`/api/share/${resolvedParams.shareId}?ownerPreview=${ownerPreview ? '1' : '0'}`, { cache: 'no-store' });
        if (!response.ok) throw new Error('Calendar not found');
        const data: Calendar = await response.json();
        setCalendar(data);
        if (data.signedIn) {
          const opened = await fetch(`/api/share/${resolvedParams.shareId}/open`, { cache: 'no-store' });
          if (opened.ok) setOpenedDoors(await opened.json());
        } else {
          try {
            const saved = JSON.parse(localStorage.getItem(`doorly-progress:${resolvedParams.shareId}`) || '[]');
            if (Array.isArray(saved)) setOpenedDoors(saved.filter((d) => Number.isInteger(d.day) && d.day >= 1 && d.day <= 25));
          } catch { /* Browsing can continue without local storage. */ }
        }
      } catch {
        setError('Unable to load this calendar. Please check the link and try again.');
      } finally { setLoading(false); }
    };
    loadData();
  }, [resolvedParams, ownerPreview]);

  // Refresh availability when a new day starts or the visitor returns to the tab.
  useEffect(() => {
    if (!resolvedParams) return;
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch(`/api/share/${resolvedParams.shareId}?ownerPreview=${ownerPreview ? '1' : '0'}`, { cache: 'no-store' });
        if (response.ok) {
          const data: Calendar = await response.json();
          if (active) setCalendar(data);
        }
      } catch { /* Keep the current view and retry at the next refresh. */ }
    };
    const timer = window.setInterval(refresh, 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [resolvedParams, ownerPreview]);

  const handleDayClick = async (day: number) => {
    if (!calendar || !resolvedParams) return;
    try {
      const response = await fetch(`/api/share/${resolvedParams.shareId}/open`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ day, preview: isOwner }),
      });
      const data = await response.json();
      if (!response.ok) { setError(data.error || 'Cannot open this door yet'); return; }
      setError('');
      setSelectedDay(day);
      setSelectedEntry(data.entry);
      if (!isOwner) {
        const next = [...openedDoors.filter((item) => item.day !== day), { day, openedAt: new Date().toISOString() }];
        setOpenedDoors(next);
        if (!calendar.signedIn) {
          try { localStorage.setItem(`doorly-progress:${resolvedParams.shareId}`, JSON.stringify(next)); } catch { /* Storage may be disabled. */ }
        }
      }
    } catch { setError('Could not open this door. Please try again.'); }
  };
  const isDoorOpenable = (day: number) => calendar?.entries.some((entry) => entry.day === day && entry.available) ?? false;
  const isDoorOpened = (day: number) => openedDoors.some((door) => door.day === day);

  if (loading) {
    return (
      <div className='min-h-screen flex items-center justify-center bg-gradient-to-br from-red-50 via-white to-green-50'>
        <div className='text-2xl text-gray-600'>
          Loading your advent calendar...
        </div>
      </div>
    );
  }

  if (error && !calendar) {
    return (
      <div className='min-h-screen flex items-center justify-center bg-gradient-to-br from-red-50 via-white to-green-50'>
        <div className='text-center'>
          <div className='text-6xl mb-4'>🎄</div>
          <div className='text-2xl text-red-600 mb-4'>{error}</div>
          <Link
            href='/'
            className='inline-block text-white px-8 py-3 rounded-full hover:opacity-90 transition font-semibold'
            style={{
              background: 'linear-gradient(to right, #dc2626, #16a34a)',
            }}
          >
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  if (!calendar) return null;

  // Get button styles based on calendar settings
  const buttonStyles = getButtonStyles(
    calendar.buttonStyle || 'gradient',
    calendar.buttonPrimaryColor || calendar.primaryColor || '#dc2626',
    calendar.buttonSecondaryColor || calendar.secondaryColor || '#16a34a'
  );

  // Get theme styles
  const themeStyles = getThemeStyles(
    calendar.theme
      ? {
          id: calendar.theme,
          name: '',
          description: '',
          backgroundColor: calendar.backgroundColor || '#f9fafb',
          backgroundPattern: calendar.backgroundPattern || 'none',
          primaryColor: calendar.primaryColor || '#dc2626',
          secondaryColor: calendar.secondaryColor || '#16a34a',
          textColor: calendar.textColor || '#111827',
          snowflakesEnabled: calendar.snowflakesEnabled !== false,
        }
      : null
  );

  return (
    <div
      className='min-h-screen'
      style={{
        ...themeStyles,
        minHeight: '100vh',
      }}
    >
      {/* Snowflakes - conditionally rendered */}
      {calendar.snowflakesEnabled !== false && (
        <div className='fixed inset-0 pointer-events-none overflow-hidden'>
          <div className='snowflake'>❄</div>
          <div className='snowflake'>❅</div>
          <div className='snowflake'>❆</div>
        </div>
      )}

      {/* Navigation */}
      <nav className='bg-white/80 backdrop-blur-sm border-b border-red-100'>
        <div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
          <div className='flex justify-between items-center h-16'>
            <Link href='/' className='flex items-center space-x-2'>
              <Image
                src='/doorlyadvent.png'
                alt='Doorly Advent Logo'
                width={40}
                height={40}
                className='object-contain'
              />
              <span className='text-2xl font-bold'>
                <span className='text-red-600'>Doorly</span>{' '}
                <span className='text-green-600'>Advent</span>
              </span>
            </Link>
          </div>
        </div>
      </nav>

      <main className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 relative z-10'>
        <div className='text-center mb-12'>
          <h1
            className='text-5xl font-bold mb-4'
            style={{
              color: calendar.textColor || '#111827',
            }}
          >
            {calendar.title}
          </h1>
          {calendar.description && (
            <p
              className='text-xl mb-2'
              style={{ color: calendar.textColor || '#4b5563' }}
            >
              {calendar.description}
            </p>
          )}
          {calendar.user.name && (
            <p style={{ color: calendar.textColor || '#6b7280' }}>
              Created by {calendar.user.name}
            </p>
          )}
          <p className='mt-4' style={{ color: calendar.textColor || '#111827' }}>Doors open at midnight in {calendar.timeZone}, December {calendar.seasonYear}. Past doors remain available.</p>
          {!isOwner && <p className='mt-2' style={{ color: calendar.textColor || '#111827' }}>{openedDoors.length} of 25 doors opened{!calendar.signedIn ? ' · Progress is saved in this browser' : ''}</p>}
          {ownerPreview && isOwner && (
            <div className='mt-4 inline-block bg-blue-100 border-2 border-blue-300 text-blue-700 px-6 py-3 rounded-lg font-semibold'>
              🔓 Owner Preview Mode - All doors unlocked for testing
            </div>
          )}
        </div>

        {error && (
          <div className='mb-6 bg-red-50 border-2 border-red-200 text-red-600 px-6 py-4 rounded-lg text-center font-semibold'>
            {error}
          </div>
        )}

        {/* Calendar Grid */}
        <div className='grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-4 mb-12 max-w-4xl mx-auto'>
          {Array.from({ length: 25 }, (_, i) => i + 1).map((day) => {
            const hasEntry = calendar.entries.some((e) => e.day === day);
            const isOpened = isDoorOpened(day);
            const canOpen = isDoorOpenable(day);

            // Apply theme date styling
            const style: React.CSSProperties = {
              borderRadius: calendar.dateBorderRadius || '16px',
            };

            if (hasEntry) {
              const isGradient =
                (calendar.dateButtonStyle || 'gradient') === 'gradient';
              if (isOpened) {
                // Opened state
                if (
                  isGradient &&
                  calendar.dateOpenedPrimaryColor &&
                  calendar.dateOpenedSecondaryColor
                ) {
                  style.backgroundImage = `linear-gradient(135deg, ${calendar.dateOpenedPrimaryColor}, ${calendar.dateOpenedSecondaryColor})`;
                } else if (calendar.dateOpenedPrimaryColor) {
                  style.backgroundColor = calendar.dateOpenedPrimaryColor;
                } else {
                  style.backgroundColor = calendar.secondaryColor || '#16a34a';
                }
                style.color = calendar.dateTextColor || '#ffffff';
              } else if (canOpen) {
                // Unopened but available
                if (
                  isGradient &&
                  calendar.datePrimaryColor &&
                  calendar.dateSecondaryColor
                ) {
                  style.backgroundImage = `linear-gradient(135deg, ${calendar.datePrimaryColor}, ${calendar.dateSecondaryColor})`;
                } else if (calendar.datePrimaryColor) {
                  style.backgroundColor = calendar.datePrimaryColor;
                } else {
                  style.backgroundColor = calendar.primaryColor || '#dc2626';
                }
                style.color = calendar.dateTextColor || '#ffffff';
              } else {
                // Not available yet
                style.backgroundColor =
                  calendar.dateUnavailableColor || '#d1d5db';
                style.color = '#6b7280';
              }
            } else {
              // No entry
              style.backgroundColor =
                calendar.dateUnavailableColor || '#d1d5db';
              style.color = '#9ca3af';
            }

            return (
              <button
                key={day}
                onClick={() => handleDayClick(day)}
                disabled={!hasEntry || !canOpen}
                aria-label={`Day ${day}: ${!hasEntry ? 'no entry yet' : !canOpen ? `opens December ${day}, ${calendar.seasonYear} (${calendar.timeZone})` : isOpened ? 'opened' : 'ready to open'}`}
                title={!hasEntry ? 'No entry yet' : !canOpen ? `Opens December ${day}, ${calendar.seasonYear} (${calendar.timeZone})` : isOpened ? 'Opened' : 'Ready to open'}
                style={style}
                className={`aspect-square font-bold text-2xl transition-all transform hover:scale-105 shadow-lg ${
                  !hasEntry || !canOpen
                    ? 'opacity-50 cursor-not-allowed'
                    : ''
                }`}
              >
                <div className='flex flex-col items-center justify-center h-full'>
                  <span>{day}</span>
                  <span aria-hidden='true' className='text-xs sm:text-sm font-normal'>{!hasEntry ? 'Empty' : !canOpen ? '🔒' : isOpened ? '✓ Opened' : 'Open'}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Entry Modal */}
        {selectedDay && selectedEntry && (
          <div
            className='fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50'
            onClick={() => { setSelectedDay(null); setSelectedEntry(null); }}
          >
            <div
              className='bg-white rounded-3xl shadow-2xl max-w-3xl w-full overflow-hidden'
              onClick={(e) => e.stopPropagation()}
              ref={dialogRef}
              role='dialog'
              aria-labelledby='entry-dialog-title'
              aria-modal='true'
            >
              <div
                className='max-h-[90vh] overflow-y-auto p-8 scrollbar-rounded relative'
                style={{
                  background: selectedEntry.backgroundGradientEnabled
                    ? `linear-gradient(135deg, ${
                        selectedEntry.backgroundColor || '#ffffff'
                      }, ${
                        selectedEntry.backgroundGradientColor2 || '#ffffff'
                      })`
                    : selectedEntry.backgroundColor || 'transparent',
                }}
              >
                {/* Full-modal decorations (Snowfall, Confetti, Stars, Candle, Aurora, Ribbons) */}
                {selectedEntry.decorationEnabled &&
                  (selectedEntry.decorationType === 'SNOW' ||
                    selectedEntry.decorationType === 'CONFETTI' ||
                    selectedEntry.decorationType === 'STARS' ||
                    selectedEntry.decorationType === 'CANDLE' ||
                    selectedEntry.decorationType === 'AURORA' ||
                    selectedEntry.decorationType === 'RIBBONS') && (
                    <div className='absolute inset-0 pointer-events-none z-30'>
                      {selectedEntry.decorationType === 'SNOW' && (
                        <SnowfallDecoration
                          density={
                            selectedEntry.decorationOptions?.density ?? 0.6
                          }
                          speed={selectedEntry.decorationOptions?.speed ?? 1}
                        />
                      )}
                      {selectedEntry.decorationType === 'CONFETTI' && (
                        <ConfettiDecoration
                          colors={
                            selectedEntry.decorationOptions?.colors ?? undefined
                          }
                          density={
                            selectedEntry.decorationOptions?.density ?? 0.6
                          }
                          speed={selectedEntry.decorationOptions?.speed ?? 1}
                        />
                      )}
                      {selectedEntry.decorationType === 'STARS' && (
                        <StarsDecoration
                          color={
                            selectedEntry.decorationOptions?.color ?? '#ffd33b'
                          }
                          size={selectedEntry.decorationOptions?.size ?? 1}
                          density={
                            selectedEntry.decorationOptions?.density ?? 0.5
                          }
                          twinkleSpeed={
                            selectedEntry.decorationOptions?.twinkleSpeed ?? 1
                          }
                        />
                      )}
                      {selectedEntry.decorationType === 'CANDLE' && (
                        <CandleDecoration
                          count={selectedEntry.decorationOptions?.count ?? 4}
                          flameColor={
                            selectedEntry.decorationOptions?.flameColor ??
                            '#ff6600'
                          }
                          intensity={
                            selectedEntry.decorationOptions?.intensity ?? 1
                          }
                        />
                      )}
                      {selectedEntry.decorationType === 'AURORA' && (
                        <AuroraDecoration
                          colors={
                            selectedEntry.decorationOptions?.colors ?? undefined
                          }
                          speed={selectedEntry.decorationOptions?.speed ?? 1}
                          intensity={
                            selectedEntry.decorationOptions?.intensity ?? 0.7
                          }
                        />
                      )}
                      {selectedEntry.decorationType === 'RIBBONS' && (
                        <RibbonsDecoration
                          colors={
                            selectedEntry.decorationOptions?.colors ?? undefined
                          }
                          count={selectedEntry.decorationOptions?.count ?? 4}
                          speed={selectedEntry.decorationOptions?.speed ?? 1}
                        />
                      )}
                    </div>
                  )}

                <div className='flex justify-between items-start mb-6'>
                  <h2
                    id='entry-dialog-title'
                    className='text-3xl font-bold'
                    style={{ color: selectedEntry.textColor || '#374151' }}
                  >
                    Day {selectedDay}: {selectedEntry.title}
                  </h2>
                  <button
                    onClick={() => { setSelectedDay(null); setSelectedEntry(null); }}
                    aria-label='Close entry'
                    className='text-3xl transition-opacity hover:opacity-70'
                    style={{ color: selectedEntry.textColor || '#374151' }}
                  >
                    ×
                  </button>
                </div>

                {/* Video (if present) */}
                {selectedEntry.videoUrl && isSafeVideoUrl(selectedEntry.videoUrl) && (
                  <div className='mb-6 rounded-xl overflow-hidden'>
                    <div className='aspect-video'>
                      <iframe
                        src={selectedEntry.videoUrl}
                        title={selectedEntry.title}
                        className='w-full h-full'
                        allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture'
                        allowFullScreen
                      />
                    </div>
                  </div>
                )}

                {/* Image (if present) */}
                {selectedEntry.imageUrl && isSafeWebUrl(selectedEntry.imageUrl) && (
                  <div className='mb-6 rounded-xl overflow-hidden'>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selectedEntry.imageUrl}
                      alt={selectedEntry.title}
                      className='w-full h-auto'
                    />
                  </div>
                )}

                {/* Text / Poem (if present) */}
                {selectedEntry.content && (
                  <div
                    style={{
                      padding: selectedEntry.borderGradientEnabled
                        ? selectedEntry.borderWidth || '2px'
                        : '0',
                      background: selectedEntry.borderGradientEnabled
                        ? `linear-gradient(135deg, ${
                            selectedEntry.borderColor || '#000000'
                          }, ${
                            selectedEntry.borderGradientColor2 || '#000000'
                          })`
                        : 'transparent',
                      borderRadius: selectedEntry.borderRadius || '0px',
                      boxShadow: selectedEntry.boxShadow || 'none',
                    }}
                  >
                    <div
                      className='whitespace-pre-wrap flex flex-col relative overflow-hidden'
                      style={{
                        fontFamily: entryFontStack(selectedEntry.fontFamily),
                        fontSize: selectedEntry.fontSize || '16px',
                        color: selectedEntry.textColor || '#374151',
                        background: 'transparent',
                        textAlign: (selectedEntry.textAlign || 'center') as
                          | 'left'
                          | 'center'
                          | 'right'
                          | 'justify',
                        borderColor: selectedEntry.borderGradientEnabled
                          ? 'transparent'
                          : selectedEntry.borderColor,
                        borderWidth: selectedEntry.borderGradientEnabled
                          ? '0'
                          : selectedEntry.borderWidth || '0px',
                        borderStyle: (selectedEntry.borderStyle || 'solid') as
                          | 'solid'
                          | 'dashed'
                          | 'dotted'
                          | 'none',
                        borderRadius: selectedEntry.borderGradientEnabled
                          ? `calc(${selectedEntry.borderRadius || '0px'} - ${
                              selectedEntry.borderWidth || '2px'
                            })`
                          : selectedEntry.borderRadius || '0px',
                        padding: selectedEntry.padding || '16px',
                        alignItems:
                          selectedEntry.textAlign === 'left'
                            ? 'flex-start'
                            : selectedEntry.textAlign === 'right'
                            ? 'flex-end'
                            : selectedEntry.textAlign === 'justify'
                            ? 'stretch'
                            : 'center',
                        justifyContent:
                          selectedEntry.verticalAlign === 'top'
                            ? 'flex-start'
                            : selectedEntry.verticalAlign === 'bottom'
                            ? 'flex-end'
                            : 'center',
                        minHeight: '200px',
                        ...(selectedEntry.isPoem && {
                          fontStyle: 'italic',
                          lineHeight: '1.75',
                        }),
                      }}
                    >
                      {/* Lights & Glow constrained to content box */}
                      {selectedEntry.decorationEnabled &&
                        selectedEntry.decorationType === 'LIGHTS' && (
                          <LightsDecoration
                            colors={
                              selectedEntry.decorationOptions?.colors ??
                              undefined
                            }
                            speed={selectedEntry.decorationOptions?.speed ?? 1}
                            brightness={
                              selectedEntry.decorationOptions?.brightness ?? 1
                            }
                          />
                        )}
                      {selectedEntry.decorationEnabled &&
                        selectedEntry.decorationType === 'GLOW' && (
                          <GlowDecoration
                            color={
                              selectedEntry.decorationOptions?.color ??
                              '#ffd33b'
                            }
                            intensity={
                              selectedEntry.decorationOptions?.intensity ?? 0.7
                            }
                            pulse={
                              selectedEntry.decorationOptions?.pulse ?? true
                            }
                          />
                        )}
                      <EntryContent content={selectedEntry.content} format={selectedEntry.contentFormat} />
                    </div>
                  </div>
                )}

                {/* External Link Button */}
                {selectedEntry.linkUrl && isSafeWebUrl(selectedEntry.linkUrl) && (
                  <div className='mt-6'>
                    <a
                      href={selectedEntry.linkUrl}
                      target='_blank'
                      rel='noopener noreferrer'
                      style={buttonStyles}
                      className='inline-block w-full text-center text-white px-6 py-4 rounded-xl hover:opacity-90 transition font-semibold text-lg shadow-lg'
                    >
                      🔗 {selectedEntry.linkText || 'Visit Link'}
                    </a>
                  </div>
                )}

                {/* Fallback if no content at all (should be rare) */}
                {!selectedEntry.content &&
                  !selectedEntry.imageUrl &&
                  !selectedEntry.videoUrl &&
                  !selectedEntry.linkUrl && (
                    <div className='text-center text-gray-500 italic'>
                      No content available for this entry.
                    </div>
                  )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
