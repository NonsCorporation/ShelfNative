<script lang="ts" module>
  // Rounded, 1.5px-stroke line icons on a 24px grid (round caps and joins).
  // The cloud the sync icons share.
  const CLOUD = '<path d="M7 19a4.5 4.5 0 0 1-.5-8.97 6 6 0 0 1 11.5 1.2A3.9 3.9 0 0 1 17 19z"/>'
  const paths = {
    minimize: '<path d="M6 12h12"/>',
    maximize: '<rect x="6" y="6" width="12" height="12" rx="3"/>',
    restore:
      '<rect x="5" y="8.5" width="10.5" height="10.5" rx="2.5"/><path d="M8.5 5.5h7a3 3 0 0 1 3 3v7"/>',
    close: '<path d="M7 7l10 10M17 7L7 17"/>',
    book: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z"/><path d="M5 20.5A2.5 2.5 0 0 1 7.5 18H19v3H7.5A2.5 2.5 0 0 1 5 20.5z"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="0.6"/><circle cx="4.5" cy="12" r="0.6"/><circle cx="4.5" cy="18" r="0.6"/>',
    more: '<circle cx="6" cy="12" r="0.8"/><circle cx="12" cy="12" r="0.8"/><circle cx="18" cy="12" r="0.8"/>',
    image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20 16l-4.5-4.5L7 19"/>',
    swap: '<path d="M7 5L4 8l3 3"/><path d="M4 8h13"/><path d="M17 13l3 3-3 3"/><path d="M20 16H7"/>',
    trash: '<path d="M5 7h14M10 4h4M7 7l.8 11.2A2 2 0 0 0 9.8 20h4.4a2 2 0 0 0 2-1.8L17 7"/><path d="M10 11v5M14 11v5"/>',
    font: '<path d="M3.5 19L8.5 6l5 13M5.2 14.5h6.6"/><circle cx="17.5" cy="15.5" r="2.5"/><path d="M20 13v6"/>',
    layoutScroll: '<rect x="6" y="3.5" width="12" height="17" rx="3"/><path d="M10 9h4M10 12h4M10 15h4"/>',
    layoutSingle: '<rect x="7" y="4" width="10" height="16" rx="2.5"/>',
    layoutDouble: '<rect x="3.5" y="5" width="7.5" height="14" rx="2"/><rect x="13" y="5" width="7.5" height="14" rx="2"/>',
    minus: '<path d="M6 12h12"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    marker: '<path d="M14.5 4.5l5 5-9 9H5.5v-5z"/><path d="M4 21h9"/>',
    underline: '<path d="M7 4.5v7a5 5 0 0 0 10 0v-7"/><path d="M5 20h14"/>',
    share: '<circle cx="6" cy="12" r="2.4"/><circle cx="17.5" cy="6" r="2.4"/><circle cx="17.5" cy="18" r="2.4"/><path d="M8.2 10.9l7.1-3.7M8.2 13.1l7.1 3.7"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 9V6.5a2 2 0 0 0-2-2H6.5a2 2 0 0 0-2 2V13a2 2 0 0 0 2 2H9"/>',
    bookmark: '<path d="M7.5 4.5h9a1.5 1.5 0 0 1 1.5 1.5v14l-6-4.2L6 20V6a1.5 1.5 0 0 1 1.5-1.5z"/>',
    notes: '<path d="M5 7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8.5L14.5 20H8a3 3 0 0 1-3-3z"/><path d="M14.5 20v-2.5a2 2 0 0 1 2-2H19"/><path d="M9 9h6M9 12.5h3.5"/>',
    fullscreen: '<path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3"/>',
    exitFullscreen: '<path d="M9 4v3a2 2 0 0 1-2 2H4M20 9h-3a2 2 0 0 1-2-2V4M15 20v-3a2 2 0 0 1 2-2h3M4 15h3a2 2 0 0 1 2 2v3"/>',
    checkAll: '<path d="M3.5 7.5l2.2 2.2L10 5.5"/><path d="M3.5 15.5l2.2 2.2L10 13.5"/><path d="M13.5 8h7M13.5 16h7"/>',
    pencil: '<path d="M4.5 19.5l1-4.5L16 4.5a2.1 2.1 0 0 1 3 3L8.5 18z"/><path d="M14 6.5l3 3"/>',
    toc: '<path d="M9.5 6h10.5M9.5 12h10.5M9.5 18h10.5"/><circle cx="4.7" cy="6" r="0.9"/><circle cx="4.7" cy="12" r="0.9"/><circle cx="4.7" cy="18" r="0.9"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v3.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 4 17.5v-9A2.5 2.5 0 0 1 6.5 6H10"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    gear: '<path d="M10.69 4.92L10.94 2.66L13.06 2.66L13.31 4.92L16.08 6.07L17.85 4.64L19.36 6.15L17.93 7.92L19.08 10.69L21.34 10.94L21.34 13.06L19.08 13.31L17.93 16.08L19.36 17.85L17.85 19.36L16.08 17.93L13.31 19.08L13.06 21.34L10.94 21.34L10.69 19.08L7.92 17.93L6.15 19.36L4.64 17.85L6.07 16.08L4.92 13.31L2.66 13.06L2.66 10.94L4.92 10.69L6.07 7.92L4.64 6.15L6.15 4.64L7.92 6.07z"/><circle cx="12" cy="12" r="3"/>',
    folder: '<path d="M4 7a2 2 0 0 1 2-2h3.5l2 2.5H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
    // A folder with two books standing in it: folders shown with their covers.
    folderTiles:
      '<path d="M4 7a2 2 0 0 1 2-2h3.5l2 2.5H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><rect x="8" y="11" width="3" height="5" rx="0.6"/><rect x="13" y="11" width="3" height="5" rx="0.6"/>',
    flatten: '<path d="M12 3.5v9M8 8.5l4 4 4-4"/><path d="M5 16.5h14M5 20.5h14"/>',
    unfold: '<path d="M8 9.5l4-4 4 4M8 14.5l4 4 4-4"/>',
    fold: '<path d="M8 5.5l4 4 4-4M8 18.5l4-4 4 4"/>',
    folderPlus: '<path d="M4 7a2 2 0 0 1 2-2h3.5l2 2.5H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M12 10.5v5M9.5 13h5"/>',
    tag: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11l8.6 8.6a1.5 1.5 0 0 1 0 2.1l-4.9 4.9a1.5 1.5 0 0 1-2.1 0L4 11z"/><circle cx="8.2" cy="8.2" r="1.1"/>',
    pin: '<path d="M9 4.5h6M10 4.5l-.5 5L6.5 12.5v1.2h11v-1.2l-3-3-.5-5"/><path d="M12 13.7v5.8"/>',
    palette:
      '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.4-9-7.4z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>',
    screen: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2"/><path d="M9 20h6M12 16v4"/>',
    code: '<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    // Synced is just the cloud: the other states add as little as they can.
    cloud: CLOUD,
    cloudAlert: `${CLOUD}<path d="M12 12.2v3M12 17.2v.1"/>`,
    cloudOff: `${CLOUD}<path d="M4 4l16 16"/>`,
    cloudWait: `${CLOUD}<path d="M9 14.6h.01M12 14.6h.01M15 14.6h.01"/>`,
    refresh: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    play: '<path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.8l-10-6.5A1 1 0 0 0 8 5.5z"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
    listen: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><path d="M4 15.5a2 2 0 0 1 2-2h1a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2zM20 15.5a2 2 0 0 0-2-2h-1a1 1 0 0 0-1 1V19a1 1 0 0 0 1 1h1a2 2 0 0 0 2-2z"/>',
    person: '<circle cx="12" cy="8" r="3.8"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    translate: '<path d="M4 6h9M8.5 4v2M11 6c-.8 3.5-3.4 6.4-6.5 8M6.5 9.5c1.2 2 3 3.4 5 4.3"/><path d="M12.5 20l4-9 4 9M14 17h5"/>',
    select: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.5 2.5 5-5.3"/>',
    expand: '<path d="M14 4h6v6"/><path d="M20 4l-6.5 6.5"/><path d="M10 20H4v-6"/><path d="M4 20l6.5-6.5"/>',
    download: '<path d="M12 4v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5S14.4 18.1 12 20.5C9.6 18.1 8.4 15.3 8.4 12S9.6 5.9 12 3.5z"/>',
    heart: '<path d="M12 19.5s-7.5-4.4-7.5-9.7A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6c0 5.3-7.5 9.7-7.5 9.7z"/>',
    upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M5 15v2.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V15"/>',
    home: '<path d="M4 11.2L12 4.5l8 6.7V18a2 2 0 0 1-2 2h-3.5v-5.5h-5V20H6a2 2 0 0 1-2-2z"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.3 8.7l-1.9 4.7-4.7 1.9 1.9-4.7z"/>',
    library: '<rect x="4" y="4.5" width="4" height="15" rx="1"/><rect x="8" y="4.5" width="4" height="15" rx="1"/><path d="M13.6 6.2l3-.8a1 1 0 0 1 1.2.7l3 11.6a1 1 0 0 1-.7 1.2l-2 .5a1 1 0 0 1-1.2-.7L13 7.4a1 1 0 0 1 .6-1.2z"/>',
    stats: '<path d="M5 19.5v-6M12 19.5v-15M19 19.5v-9.5"/>',
    bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    chat: '<path d="M4.5 12a7.5 7 0 1 1 3.4 5.9L4.5 19l1-3.2A6.8 6.8 0 0 1 4.5 12z"/>',
    comment: '<path d="M4 7a2.5 2.5 0 0 1 2.5-2.5h11A2.5 2.5 0 0 1 20 7v7a2.5 2.5 0 0 1-2.5 2.5H12L8 20v-3.500H6.500A2.500 2.500 0 0 1 4 14z"/>',
    film: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><path d="M8 5v14M16 5v14M3.500 9.700H8M3.500 14.300H8M16 9.700h4.500M16 14.300h4.500"/>',
    tv: '<rect x="3.500" y="7.500" width="17" height="11.500" rx="2"/><path d="M8.500 3.500l3.500 4 3.500-4"/>',
    star: '<path d="M12 4l2.500 5.100 5.600.8-4 4 1 5.600-5.100-2.700-5 2.700.9-5.600-4-4 5.600-.8z"/>',
    lock: '<rect x="5.500" y="10.500" width="13" height="9.500" rx="2"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/>',
    eyeOff: '<path d="M4 4l16 16"/><path d="M9.500 6.200A9 9 0 0 1 12 5.800c4.500 0 7.500 3.700 8.500 6.200a11 11 0 0 1-2.400 3.500M6.200 8A11.500 11.500 0 0 0 3.500 12c1 2.500 4 6.200 8.500 6.200a8.700 8.700 0 0 0 3.900-.9"/>',
    eye: '<path d="M3.500 12c1-2.500 4-6.200 8.500-6.200s7.500 3.700 8.500 6.200c-1 2.500-4 6.200-8.500 6.200S4.500 14.500 3.500 12z"/><circle cx="12" cy="12" r="2.600"/>',
    send: '<path d="M5 12L4 5l16.500 7L4 19z"/><path d="M5 12h7"/>',
    reply: '<path d="M10 7L5 12l5 5"/><path d="M5 12h9a5 5 0 0 1 5 5v1"/>',
    calendar: '<rect x="4" y="5.500" width="16" height="14.500" rx="2"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
    barcode: '<path d="M4 6v12M7 6v12M10.500 6v12M13 6v12M17 6v12M20 6v12"/>',
    trophy: '<path d="M8 4.500h8V10a4 4 0 0 1-8 0z"/><path d="M8 6H4.500c0 3 1.200 4.500 3.700 5M16 6h3.500c0 3-1.200 4.500-3.700 5M12 14v3.500M8.500 20h7M9.500 17.500h5"/>',
    people: '<circle cx="9" cy="9" r="3.200"/><path d="M3 19.500a6 6 0 0 1 12 0"/><path d="M15.500 6a3.200 3.200 0 0 1 0 6.100M17.500 14.200a6 6 0 0 1 3.500 5.300"/>',
    personPlus: '<circle cx="10" cy="8.500" r="3.500"/><path d="M3.500 19.500a6.500 6.500 0 0 1 13 0M18.500 8v6M15.500 11h6"/>',
    logout: '<path d="M14 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h7"/><path d="M10.500 12H20M16.500 8.500L20 12l-3.500 3.500"/>',
    login: '<path d="M10 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7"/><path d="M4 12h10M10.500 8.500L14 12l-3.500 3.500"/>',
    shield: '<path d="M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z"/><path d="M9 12l2.200 2.200L15.300 10"/>',
    clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.200l3.200 2"/>',
    dice: '<rect x="4.500" y="4.500" width="15" height="15" rx="3"/><circle cx="9" cy="9" r=".8"/><circle cx="15" cy="15" r=".8"/><circle cx="12" cy="12" r=".8"/>',
    bulb: '<path d="M9 17.500h6M10 20.500h4"/><path d="M8.800 14.500A5.800 5.800 0 1 1 15.200 14.500V17H8.800z"/>',
    link: '<path d="M10 14a3.700 3.700 0 0 0 5.300 0l3-3A3.700 3.700 0 0 0 13 5.700l-1 1"/><path d="M14 10a3.700 3.700 0 0 0-5.300 0l-3 3A3.700 3.700 0 0 0 11 18.300l1-1"/>',
    quote: '<path d="M10 8H6.500A1.500 1.500 0 0 0 5 9.500V13h4.500v-1.500M9.500 13c0 2-1 3-3 3.500M19 8h-3.500A1.500 1.500 0 0 0 14 9.500V13h4.500v-1.500M18.500 13c0 2-1 3-3 3.500"/>',
    bold: '<path d="M7.500 5H13a3.500 3.500 0 0 1 0 7H7.500zM7.500 12H14a3.500 3.500 0 0 1 0 7H7.500z"/>',
    italic: '<path d="M10.500 5H17M7 19h6.500M14 5l-4 14"/>',
    strike: '<path d="M5 12h14"/><path d="M16.500 8c-.4-2-2-3-4.500-3-2.700 0-4.400 1.300-4.400 3.300 0 1 .4 1.800 1.200 2.400M7.500 15.500c.4 2.200 2 3.500 4.600 3.500 2.800 0 4.500-1.300 4.500-3.400"/>',
    listNumbers: '<path d="M10 6h10M10 12h10M10 18h10M4 5l1.500-1v4.500M4 14.500h2.500L4 17.500v1h3"/>',
    grip: '<circle cx="9" cy="7" r=".8"/><circle cx="15" cy="7" r=".8"/><circle cx="9" cy="12" r=".8"/><circle cx="15" cy="12" r=".8"/><circle cx="9" cy="17" r=".8"/><circle cx="15" cy="17" r=".8"/>',
    sortDown: '<path d="M7 5v14M3.500 15.500L7 19l3.500-3.500M13.500 6H21M13.500 11h5.500M13.500 16H17"/>',
    sortUp: '<path d="M7 19V5M3.500 8.500L7 5l3.500 3.500M13.500 6H17M13.500 11h5.500M13.500 16H21"/>',
    sparkles: '<path d="M10 5l1.600 4.400L16 11l-4.400 1.600L10 17l-1.600-4.400L4 11l4.400-1.600zM17.500 14.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z"/>',
    fire: '<path d="M12 20.500a6 6 0 0 0 6-6c0-4.500-4-5.500-4-10-3 1.200-4.500 4-4.300 6.500-1-.4-1.500-1.200-1.700-2.200A7 7 0 0 0 6 14.500a6 6 0 0 0 6 6z"/>',
    horizon: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/>',
    stop: '<circle cx="12" cy="12" r="8.500"/><path d="M9 9l6 6M15 9l-6 6"/>',
    done: '<path d="M2.500 12.500l4.500 4.500L16 7.500M11.500 16l1.300 1L22 7.500"/>',
    thumbUp: '<path d="M4.500 11H8v8.500H4.500zM8 11l3.500-7a2 2 0 0 1 2 2v4h4.800a1.800 1.800 0 0 1 1.700 2.200l-1.300 5.600a2 2 0 0 1-2 1.700H8"/>',
    official: '<path d="M12 3.500l2.200 1.700 2.800-.2.800 2.700 2.300 1.500-1 2.600 1 2.700-2.300 1.500-.8 2.700-2.800-.2-2.200 1.700-2.200-1.700-2.800.2-.8-2.700-2.300-1.500 1-2.700-1-2.600 2.300-1.500.8-2.700 2.800.2z"/><path d="M9 12l2.200 2.200 4-4.400"/>',
    sidebar: '<rect x="4" y="5" width="16" height="14" rx="2.500"/><path d="M9.500 5v14"/>',
    arrowUp: '<path d="M12 19V5M6.500 10.500L12 5l5.500 5.500"/>',
    camera: '<path d="M4 9a2 2 0 0 1 2-2h2l1.500-2.500h5L16 7h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.300"/>',
    merge: '<path d="M6 4v3a5 5 0 0 0 5 5h7M6 20v-3a5 5 0 0 1 5-5M15 8.500l3.500 3.500-3.500 3.500"/>',
    bingo: '<rect x="4" y="4" width="16" height="16" rx="2.500"/><path d="M9.300 4v16M14.700 4v16M4 9.300h16M4 14.700h16"/>',
  } as const
  export type IconName = keyof typeof paths
</script>

<script lang="ts">
  let { name, size = 16, filled = false }: { name: IconName; size?: number; filled?: boolean } = $props()
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill={filled ? 'currentColor' : 'none'}
  stroke="currentColor"
  stroke-width="1.5"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {@html paths[name]}
</svg>
