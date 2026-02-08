import { definePlugin } from "@utils/types";
import { findByProps } from "@webpack";
import { after, type Patch } from "@utils/patcher";
import { Devs } from "@utils/constants";

const GifHosts = [
    "tenor.com",
    "giphy.com",
    "media.discordapp.net",
    "cdn.discordapp.com",
];

const GifExtensionRegex = /\.gif($|\?)/i;

function isGifUrl(url?: string | null): boolean {
    if (!url) return false;
    if (GifExtensionRegex.test(url)) return true;
    return GifHosts.some(host => url.includes(host));
}

function isGifAttachment(attachment?: { url?: string; content_type?: string; filename?: string } | null): boolean {
    if (!attachment) return false;
    if (attachment.content_type?.includes("gif")) return true;
    if (GifExtensionRegex.test(attachment.filename ?? "")) return true;
    return isGifUrl(attachment.url);
}

function isGifEmbed(embed?: { url?: string; thumbnail?: { url?: string }; image?: { url?: string } } | null): boolean {
    if (!embed) return false;
    return (
        isGifUrl(embed.url) ||
        isGifUrl(embed.thumbnail?.url) ||
        isGifUrl(embed.image?.url)
    );
}

function messageContainsGif(message?: { attachments?: Array<{ url?: string; content_type?: string; filename?: string }>; embeds?: Array<{ url?: string; thumbnail?: { url?: string }; image?: { url?: string } }>; content?: string } | null): boolean {
    if (!message) return false;

    if (message.attachments?.some(isGifAttachment)) return true;
    if (message.embeds?.some(isGifEmbed)) return true;

    const content = message.content ?? "";
    return isGifUrl(content);
}

function hasGifPayload(args: unknown[]): boolean {
    return args.some(arg => {
        if (!arg || typeof arg !== "object") return false;

        if (messageContainsGif(arg as { attachments?: Array<{ url?: string; content_type?: string; filename?: string }>; embeds?: Array<{ url?: string; thumbnail?: { url?: string }; image?: { url?: string } }>; content?: string })) {
            return true;
        }

        if (isGifAttachment(arg as { url?: string; content_type?: string; filename?: string })) return true;
        if (isGifEmbed(arg as { url?: string; thumbnail?: { url?: string }; image?: { url?: string } })) return true;

        return false;
    });
}

export default definePlugin({
    name: "ForceGifPreview",
    description: "Always renders GIFs even when media previews are disabled in a channel.",
    authors: [Devs.Fliggy],

    start() {
        const patches: Patch[] = [];
        const mediaModule = findByProps("shouldRenderMedia", "shouldShowMedia") as
            | { shouldRenderMedia?: (...args: unknown[]) => boolean; shouldShowMedia?: (...args: unknown[]) => boolean }
            | undefined;

        if (mediaModule?.shouldRenderMedia) {
            patches.push(after("shouldRenderMedia", mediaModule, (args, res) => {
                if (res) return;
                if (hasGifPayload(args)) return true;
            }));
        }

        if (mediaModule?.shouldShowMedia) {
            patches.push(after("shouldShowMedia", mediaModule, (args, res) => {
                if (res) return;
                if (hasGifPayload(args)) return true;
            }));
        }

        this.patches = patches;
    },

    stop() {
        for (const patch of this.patches ?? []) {
            patch();
        }
    },
});
