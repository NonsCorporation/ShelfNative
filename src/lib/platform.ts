const ua = navigator.userAgent
/** A phone or tablet. */
export const isMobile = /Android|iPhone|iPad|iPod/i.test(ua)
export const isWindows = !isMobile && ua.includes('Windows')
export const isMac = !isMobile && ua.includes('Macintosh')

// Styles for phones hang off this class on <html> (see `html.mobile` rules).
if (isMobile) document.documentElement.classList.add('mobile')
if (isMac) document.documentElement.classList.add('mac')
