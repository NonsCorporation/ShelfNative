import type { IconName } from '@/ui/Icon.svelte'

// The icon of a message on the home page, by the name the server keeps (the web version's icon set).
export const BUBBLE_ICONS: Record<string, IconName> = {
  Horizon: 'horizon', IoBulb: 'bulb', IoStar: 'star', IoSparkles: 'sparkles', IoHeart: 'heart', IoTrophy: 'trophy', IoFilm: 'film', IoBook: 'book',
  IoTv: 'tv', IoLibrary: 'library', IoNotifications: 'bell', IoFlame: 'fire', IoCompass: 'compass', IoCamera: 'camera', IoThumbsUp: 'thumbUp',
  IoPeople: 'people', IoChatbubbles: 'chat', IoCalendar: 'calendar', IoRibbon: 'official',
}
export const bubbleIcon = (name: string): IconName => BUBBLE_ICONS[name] ?? 'bulb'
