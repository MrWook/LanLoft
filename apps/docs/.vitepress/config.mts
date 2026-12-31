import { defineConfig } from 'vitepress'

// The documentation for the organizers of a party. GitHub Pages serves it under the name of the repository.
export default defineConfig({
  title: 'LanLoft',
  description: 'Run a LAN party with LanLoft',
  base: '/LanLoft/',
  cleanUrls: true,
  lastUpdated: true,
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'Features', link: '/guide/features' },
      { text: 'Releases', link: 'https://github.com/MrWook/LanLoft/releases' },
    ],
    sidebar: [
      {
        text: 'Set up',
        items: [
          { text: 'Features', link: '/guide/features' },
          { text: 'Getting started', link: '/guide/getting-started' },
          { text: 'Before the party', link: '/guide/before-the-party' },
          { text: 'Accounts and staff groups', link: '/guide/accounts' },
          { text: 'Settings, menu and language', link: '/guide/settings' },
          { text: 'Troubleshooting', link: '/guide/troubleshooting' },
        ],
      },
      {
        text: 'Content',
        items: [
          { text: 'Rules and FAQ', link: '/guide/rules-faq' },
          { text: 'Downloads', link: '/guide/downloads' },
          { text: 'Games and game guides', link: '/guide/games' },
          { text: 'Timetable', link: '/guide/timetable' },
          { text: 'Seating plan', link: '/guide/seating' },
          { text: 'Sponsors', link: '/guide/sponsors' },
        ],
      },
      {
        text: 'During the party',
        items: [
          { text: 'Check-in and attendees', link: '/guide/check-in' },
          {
            text: 'Announcements and big screen',
            link: '/guide/announcements-screen',
          },
          { text: 'Who is playing (ETI)', link: '/guide/eti' },
          { text: 'Game servers', link: '/guide/game-servers' },
          { text: 'Game search', link: '/guide/game-search' },
          { text: 'Tournaments', link: '/guide/tournaments' },
          { text: 'Polls', link: '/guide/polls' },
          { text: 'Notice board', link: '/guide/board' },
          { text: 'Chat', link: '/guide/chat' },
          { text: 'Help desk and feedback', link: '/guide/help-desk' },
          { text: 'Duty rota', link: '/guide/duty' },
          { text: 'Livestream', link: '/guide/livestream' },
        ],
      },
      {
        text: 'Food and drinks',
        items: [
          { text: 'Shop and counter', link: '/guide/orders' },
          { text: 'Food runs and restaurants', link: '/guide/food-runs' },
        ],
      },
      {
        text: 'Maintain',
        items: [
          { text: 'Backup and restore', link: '/guide/backup' },
          { text: 'Update', link: '/guide/update' },
          { text: 'After the party', link: '/guide/after-the-party' },
          { text: 'Audit log', link: '/guide/audit-log' },
        ],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/MrWook/LanLoft' },
    ],
    search: { provider: 'local' },
    editLink: {
      pattern: 'https://github.com/MrWook/LanLoft/edit/main/apps/docs/:path',
    },
    footer: { message: 'Released under the MIT License.' },
  },
})
