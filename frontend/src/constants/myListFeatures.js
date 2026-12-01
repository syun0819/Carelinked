export const onlineMyList = import.meta.env.VITE_MY_LIST_ENABLED === 'true'
export const myListEnabled = import.meta.env.DEV || onlineMyList
export const searchProfilesEnabled = import.meta.env.DEV && !onlineMyList
