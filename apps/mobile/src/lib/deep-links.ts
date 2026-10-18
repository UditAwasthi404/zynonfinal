import * as Linking from "expo-linking";
import { router } from "expo-router";
import { getNotifications } from "./safe-native";

type NavPayload = {
  url?: string;
  path?: string;
  conversationId?: string;
  username?: string;
  userId?: string;
  screen?: string;
};

function navigateFromPayload(data: NavPayload | null | undefined) {
  if (!data) return;

  if (typeof data.url === "string" && data.url.length > 0) {
    openDeepLink(data.url);
    return;
  }
  if (typeof data.path === "string" && data.path.length > 0) {
    openDeepLink(data.path.startsWith("/") ? data.path : `/${data.path}`);
    return;
  }
  if (data.conversationId) {
    router.push(`/messages/${data.conversationId}`);
    return;
  }
  if (data.username) {
    router.push(`/user/${data.username}`);
    return;
  }
  if (data.userId) {
    router.push(`/story/${data.userId}`);
    return;
  }
  if (data.screen === "messages") {
    router.push("/messages");
    return;
  }
}

export function openDeepLink(raw: string) {
  try {
    const parsed = Linking.parse(raw);
    const path = (parsed.path ?? "").replace(/^\//, "");
    const parts = path.split("/").filter(Boolean);

    if (parts[0] === "messages" && parts[1]) {
      router.push(`/messages/${parts[1]}`);
      return;
    }
    if (parts[0] === "messages") {
      router.push("/messages");
      return;
    }
    if (parts[0] === "user" && parts[1]) {
      router.push(`/user/${parts[1]}`);
      return;
    }
    if (parts[0] === "story" && parts[1]) {
      router.push(`/story/${parts[1]}`);
      return;
    }
    if (parts[0] === "tag" && parts[1]) {
      router.push(`/tag/${parts[1]}`);
      return;
    }
    if (parts[0] === "place" && parts[1]) {
      router.push(`/place/${parts[1]}`);
      return;
    }
    if (parts[0] === "create") {
      router.push("/create");
      return;
    }
    if (parts[0] === "live") {
      if (parts[1]) router.push(`/live/${parts[1]}`);
      else router.push("/live");
      return;
    }
    if (parts[0] === "p" && parts[1]) {
      // single-post deep link — open author feed for now
      return;
    }
  } catch {
    /* ignore bad URLs */
  }
}

export function attachDeepLinkHandlers() {
  const onUrl = ({ url }: { url: string }) => openDeepLink(url);

  void Linking.getInitialURL().then((url) => {
    if (url) openDeepLink(url);
  });
  const subLink = Linking.addEventListener("url", onUrl);

  let subNotif: { remove: () => void } | null = null;
  void getNotifications().then((Notifications) => {
    if (!Notifications) return;
    void Notifications.getLastNotificationResponseAsync()
      .then((res) => {
        if (res?.notification.request.content.data) {
          navigateFromPayload(
            res.notification.request.content.data as NavPayload,
          );
        }
      })
      .catch(() => undefined);

    try {
      subNotif = Notifications.addNotificationResponseReceivedListener(
        (res) => {
          navigateFromPayload(
            res.notification.request.content.data as NavPayload,
          );
        },
      );
    } catch {
      /* Expo Go without push native module */
    }
  });

  return () => {
    subLink.remove();
    subNotif?.remove();
  };
}
