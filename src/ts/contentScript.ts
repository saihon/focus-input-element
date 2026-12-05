// https://github.com/ccampbell/mousetrap
// https://craig.is/killing/mice
import Mousetrap from "mousetrap"; // global-bind must be import after Mousetrap
import "mousetrap/plugins/global-bind/mousetrap-global-bind";

import { ItemObject, StorageLocal } from "./storageLocal";
import { FocusableElement } from "./focusableElement";
import { Focus, FocusOptions } from "./focus";
import { Finder } from "./finder";

function isExcludedSite(url: string, excludedSites: string): boolean {
    if (!excludedSites) return false;
    let page: URL;
    try {
        page = new URL(url);
    } catch {
        return false; // about:*, moz-extension:*, etc. — never matches
    }
    const host = page.hostname;

    return excludedSites.split(/\r?\n/).some((raw) => {
        const p = raw.trim().toLowerCase();
        if (!p || p.startsWith("#")) return false;

        // "https://github.com/org/repo" → same origin + path prefix
        if (p.startsWith("http://") || p.startsWith("https://")) {
            try {
                const pat = new URL(p);
                return pat.origin === page.origin &&
                       page.pathname.startsWith(pat.pathname);
            } catch {
                return false;
            }
        }

        // "*.github.com" → subdomains
        if (p.startsWith("*.")) return host.endsWith(p.slice(1));

        // "github.com" → exact host or any subdomain (www.github.com, …)
        return host === p || host.endsWith("." + p);
    });
}

function autofocus(items: ItemObject) {
    const settings = items.settings;
    if (isExcludedSite(location.href, settings.excludedSites)) return;

    const finder = Finder.new(settings.nearest);

    if (settings.autofocus) {
        const focusableElement = finder.getFirstFocusableElement();
        if (typeof focusableElement == "undefined") return;
        focusableElement.activate(settings.selectAll);
    }
}

function bindCallback(items: ItemObject): (e: Event, combo: string) => any {
    return (e: Event, combo: string) => {
        e.preventDefault();

        const settings = items.settings;
        const keys = settings.keys;

        if (keys.blur == combo) {
            const active = document.activeElement;
            const selection = window.getSelection();
            if (selection != null) {
                selection.removeAllRanges();
            }
            if (active != null) {
                (active as HTMLElement).blur();
            }
            window.top?.focus();
            return;
        }

        const finder = Finder.new(settings.nearest);
        let element: FocusableElement | undefined;

        switch (combo) {
            case keys.next:
                element = finder.getNextFocusableElement();
                break;
            case keys.prev:
                element = finder.getPrevFocusableElement();
                break;
            case keys.first:
                element = finder.getFirstFocusableElement();
                break;
            case keys.last:
                element = finder.getLastFocusableElement();
                break;
            default:
                return;
        }

        // console.log(e, combo);
        // console.log(element);

        if (typeof element != "undefined") {
            const focusOptions: FocusOptions = {
                scroll: settings.scroll,
                marker: settings.marker,
                selectAll: settings.selectAll,
            };
            Focus.new(focusOptions).on(element);
        }
    };
}

StorageLocal.get((items) => {
    Mousetrap.bindGlobal(ItemObject.shortcutKeys(items), bindCallback(items));
    autofocus(items);
});

const onChangedCallback = (items: ItemObject) => {
    Mousetrap.reset();
    Mousetrap.bindGlobal(ItemObject.shortcutKeys(items), bindCallback(items));
};

StorageLocal.onChangedListener(onChangedCallback);
