export type SettingsNavItem = {
  href: string;
  title: string;
  description: string;
};

export type SettingsNavGroup = {
  id: string;
  title: string;
  description: string;
  items: SettingsNavItem[];
};

/** Single source of truth for settings hub + sidebar. */
export const SETTINGS_NAV: SettingsNavGroup[] = [
  {
    id: "activity",
    title: "Your activity",
    description: "Saved content, archive, and how you spend time here",
    items: [
      {
        href: "/settings/saved",
        title: "Saved",
        description: "Posts you’ve bookmarked",
      },
      {
        href: "/settings/archive",
        title: "Archive",
        description: "Posts you’ve archived from your profile",
      },
      {
        href: "/settings/your-activity",
        title: "Your activity",
        description: "Review likes, comments, and recent actions",
      },
      {
        href: "/settings/notifications",
        title: "Notifications",
        description: "Choose what you’re alerted about",
      },
      {
        href: "/settings/time-management",
        title: "Time management",
        description: "Daily limits and reminders",
      },
    ],
  },
  {
    id: "visibility",
    title: "Who can see your content",
    description: "Profile visibility, story, comments, and sharing",
    items: [
      {
        href: "/settings/account-privacy",
        title: "Account privacy",
        description: "Public or private account",
      },
      {
        href: "/settings/close-friends",
        title: "Close Friends",
        description: "People who see your close-friends story",
      },
      {
        href: "/settings/blocked",
        title: "Blocked",
        description: "Accounts you’ve blocked",
      },
      {
        href: "/settings/story",
        title: "Story",
        description: "Who can reply and see your activity",
      },
      {
        href: "/settings/comments",
        title: "Comments",
        description: "Who can comment on your posts",
      },
      {
        href: "/settings/sharing-and-remixes",
        title: "Sharing and remixes",
        description: "How others can share your content",
      },
    ],
  },
  {
    id: "interactions",
    title: "How others can interact with you",
    description: "Messages, tags, follows, and limits",
    items: [
      {
        href: "/settings/messages-and-story-replies",
        title: "Messages and story replies",
        description: "Who can message or reply to your story",
      },
      {
        href: "/settings/tags-and-mentions",
        title: "Tags and mentions",
        description: "Control tags and @mentions",
      },
      {
        href: "/settings/restricted",
        title: "Restricted",
        description: "Limit interactions without blocking",
      },
      {
        href: "/settings/limit-interactions",
        title: "Limit interactions",
        description: "Temporarily limit comments and messages",
      },
      {
        href: "/settings/hidden-words",
        title: "Hidden Words",
        description: "Filter offensive words from comments",
      },
      {
        href: "/settings/follow-and-invite",
        title: "Follow and invite friends",
        description: "Follow suggestions and invites",
      },
      {
        href: "/settings/follow-requests",
        title: "Follow requests",
        description: "Approve or decline people who want to follow",
      },
    ],
  },
  {
    id: "feed",
    title: "What you see",
    description: "Favorites, muted accounts, and content preferences",
    items: [
      {
        href: "/settings/insights",
        title: "Insights",
        description: "Reach and engagement for your content",
      },
      {
        href: "/settings/favorites",
        title: "Favorites",
        description: "People you want to see first",
      },
      {
        href: "/settings/muted-accounts",
        title: "Muted accounts",
        description: "Hide posts without unfollowing",
      },
      {
        href: "/settings/content-preferences",
        title: "Content preferences",
        description: "Sensitive content and suggestions",
      },
      {
        href: "/settings/like-and-share-counts",
        title: "Like and share counts",
        description: "Show or hide counts on posts",
      },
    ],
  },
  {
    id: "app",
    title: "App and media",
    description: "Permissions, language, data, and accessibility",
    items: [
      {
        href: "/settings/device-permissions",
        title: "Device permissions",
        description: "Camera, mic, and notifications access",
      },
      {
        href: "/settings/linked-devices",
        title: "Linked devices",
        description: "Devices synced for encrypted chats",
      },
      {
        href: "/settings/encrypted-backup",
        title: "Encrypted backup",
        description: "Recovery key for message backups",
      },
      {
        href: "/settings/archiving-and-downloading",
        title: "Archiving and downloading",
        description: "Download your information",
      },
      {
        href: "/settings/accessibility",
        title: "Accessibility",
        description: "Motion and display preferences",
      },
      {
        href: "/settings/language",
        title: "Language",
        description: "App language",
      },
      {
        href: "/settings/data-usage",
        title: "Data usage and media quality",
        description: "Upload and playback quality",
      },
      {
        href: "/settings/website-permissions",
        title: "Website permissions",
        description: "Cookies and site access",
      },
    ],
  },
  {
    id: "support",
    title: "Help and about",
    description: "Support, privacy info, and account status",
    items: [
      {
        href: "/settings/help",
        title: "Help",
        description: "Guides and support resources",
      },
      {
        href: "/settings/privacy-center",
        title: "Privacy Center",
        description: "How we handle your data",
      },
      {
        href: "/settings/account-status",
        title: "Account Status",
        description: "Appeals and account health",
      },
      {
        href: "/settings/about",
        title: "About",
        description: "Terms, policies, and version info",
      },
      {
        href: "/roadmap",
        title: "Product roadmap",
        description: "What we’re building to surpass Instagram",
      },
    ],
  },
];
