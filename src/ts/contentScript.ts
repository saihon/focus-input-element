// https://github.com/ccampbell/mousetrap
// https://craig.is/killing/mice
import Mousetrap from "mousetrap"; // global-bind must be import after Mousetrap
import "mousetrap/plugins/global-bind/mousetrap-global-bind";

import { ItemObject, StorageLocal } from "./storageLocal";
import { FocusableElement } from "./focusableElement";
import { Focus, FocusOptions } from "./focus";
import { Finder } from "./finder";

// Convert the path part of a match pattern (e.g. "/hello/*") to a RegExp.
function pathPatternToRegExp(path: string): RegExp {
    const escaped = path
        .replace(/[.+?^${}()|[\]\\]/g, "\\$&") // escape regex special characters
        .replace(/\*/g, ".*"); // "*" matches any string
    return new RegExp("^" + escaped + "$");
}

// Check whether a single match pattern matches the given URL.
function matchesPattern(pattern: string, page: URL): boolean {
    const isWebScheme = page.protocol === "http:" || page.protocol === "https:";

    // <scheme>://<host><path>
    const m = /^(\*|https?):\/\/([^/]+)(\/.*)$/i.exec(pattern);
    if (!m) return false; // invalid patterns never match

    const scheme = m[1].toLowerCase();
    const hostPat = m[2].toLowerCase().replace(/:(\d+|\*)$/, ""); // ignore port
    const pathPat = m[3];

    // scheme: "*" matches both http and https
    if (scheme === "*") {
        if (!isWebScheme) return false;
    } else if (page.protocol !== scheme + ":") {
        return false;
    }

    // host: "*", "*.example.com", or "example.com"
    const host = page.hostname;
    if (hostPat === "*") {
        // any host
    } else if (hostPat.startsWith("*.")) {
        const base = hostPat.slice(2);
        // matches example.com itself and all of its subdomains
        if (host !== base && !host.endsWith("." + base)) return false;
    } else if (host !== hostPat) {
        return false;
    }

    // path: matched against pathname + query string (the #fragment is ignored)
    return pathPatternToRegExp(pathPat).test(page.pathname + page.search);
}

function isExcludedSite(url: string, excludedSites: string): boolean {
    if (!excludedSites) return false;
    let page: URL;
    try {
        page = new URL(url);
    } catch {
        return false; // about:*, moz-extension:*, etc. never match
    }

    return excludedSites.split(/\r?\n/).some((raw) => {
        const p = raw.trim();
        if (!p || p.startsWith("#")) return false; // skip empty lines and comments
        return matchesPattern(p, page);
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