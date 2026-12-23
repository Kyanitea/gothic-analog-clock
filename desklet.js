// Gothic Analog Clock — a local Cinnamon desklet.
// Vector artwork drawn with Cairo on a single transparent St.DrawingArea.

const Cairo = imports.cairo;
const GLib = imports.gi.GLib;
const St = imports.gi.St;

const Desklet = imports.ui.desklet;
const Settings = imports.ui.settings;

// All geometry is expressed as fractions of the clock's width. The repaint
// handler scales the Cairo context by the actual surface size, so the artwork
// stays sharp at any configured size or display scale.
const GEO = {
    outer: 0.485,          // outermost point of every dial marker
    longTip: 0.355,        // inner point of the 12 and 6 plumes
    longHalfWidth: 0.0175,
    shortLength: 0.107,
    shortHalfWidth: 0.0125,
    barInner: 0.389,       // inner end of the 3 and 9 bars
    barHalfWidth: 0.0155,
    hourLength: 0.334,     // gothic-finial hour hand
    minuteLength: 0.258,   // arrow minute hand, a little longer than the hour hand
    ornamentOuter: 0.050,  // outer radius of the four-point hub ornament
    ornamentCurve: 0.4366, // how far the ornament's sides pull in toward centre
    ornamentTip: 0.0101,   // control inset at each ornament tip
};

const PLUME_STEPS = 56;
const MIN_SIZE = 140;
const MAX_SIZE = 560;
const DEFAULT_SIZE = 260;
const DEFAULT_COLOR = "rgb(255,255,255)";

function clamp01(value) {
    return Math.max(0, Math.min(1, value));
}

// The colour chooser stores CSS-style values such as "rgb(255,255,255)" or
// "rgba(255,255,255,0.8)". Hex strings are accepted as a convenience.
function parseColor(text) {
    if (typeof text !== "string") {
        return [1, 1, 1, 1];
    }

    const value = text.trim().toLowerCase();
    const rgb = value.match(/^rgba?\((.+)\)$/);
    if (rgb) {
        const parts = rgb[1]
            .split(/[,\s/]+/)
            .filter(part => part.length > 0)
            .map(parseFloat);

        if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
            const alpha = parts.length >= 4 && Number.isFinite(parts[3]) ? parts[3] : 1;
            return [
                clamp01(parts[0] / 255),
                clamp01(parts[1] / 255),
                clamp01(parts[2] / 255),
                clamp01(alpha),
            ];
        }
    }

    const hex = value.match(/^#([0-9a-f]{3,8})$/);
    if (hex) {
        let digits = hex[1];
        if (digits.length === 3 || digits.length === 4) {
            digits = digits.split("").map(char => char + char).join("");
        }
        if (digits.length === 6 || digits.length === 8) {
            return [
                parseInt(digits.slice(0, 2), 16) / 255,
                parseInt(digits.slice(2, 4), 16) / 255,
                parseInt(digits.slice(4, 6), 16) / 255,
                digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : 1,
            ];
        }
    }

    return [1, 1, 1, 1];
}

// Local +x points radially outward from the clock centre for every helper.
// A plume has a rounded head at rOut and tapers to a needle point at
// rOut - length.
function fillPlume(cr, rOut, length, halfWidth) {
    const xTip = rOut - length;
    const xCap = rOut - halfWidth;
    const span = xCap - xTip;

    const widthAt = u => halfWidth * Math.pow(1 - Math.pow(1 - u, 2.25), 0.82);

    cr.newPath();
    cr.moveTo(xTip, 0);
    for (let i = 1; i <= PLUME_STEPS; i++) {
        const u = i / PLUME_STEPS;
        cr.lineTo(xTip + span * u, -widthAt(u));
    }
    cr.arc(xCap, 0, halfWidth, -Math.PI / 2, Math.PI / 2);
    for (let i = PLUME_STEPS; i >= 1; i--) {
        const u = i / PLUME_STEPS;
        cr.lineTo(xTip + span * u, widthAt(u));
    }
    cr.closePath();
    cr.fill();
}

function fillCapsule(cr, rIn, rOut, halfWidth) {
    const x0 = rIn + halfWidth;
    const x1 = rOut - halfWidth;

    cr.newPath();
    cr.arc(x1, 0, halfWidth, -Math.PI / 2, Math.PI / 2);
    cr.arc(x0, 0, halfWidth, Math.PI / 2, 3 * Math.PI / 2);
    cr.closePath();
    cr.fill();
}

// Four-point concave star aligned to the vertical and horizontal axes, traced
// from newornament.png. Each side is one cubic Bezier between neighbouring
// tips; GEO.ornamentCurve controls the waist while GEO.ornamentOuter sets size.
function fillOrnament(cr) {
    const r = GEO.ornamentOuter;
    const curve = GEO.ornamentCurve;
    const tip = GEO.ornamentTip;

    cr.newPath();
    for (let i = 0; i < 4; i++) {
        const angle = i * Math.PI / 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const point = (x, y) => [
            r * (x * cos - y * sin),
            r * (x * sin + y * cos),
        ];

        if (i === 0) {
            const [x0, y0] = point(0, -1);
            cr.moveTo(x0, y0);
        }
        const [x1, y1] = point(tip, -curve);
        const [x2, y2] = point(curve, -tip);
        const [x3, y3] = point(1, 0);
        cr.curveTo(x1, y1, x2, y2, x3, y3);
    }
    cr.closePath();
    cr.fill();
}

function drawDial(cr) {
    for (let i = 0; i < 12; i++) {
        cr.save();
        // i = 0 is 12 o'clock; subsequent indices move clockwise.
        cr.rotate(i * Math.PI / 6 - Math.PI / 2);
        if (i === 0 || i === 6) {
            fillPlume(cr, GEO.outer, GEO.outer - GEO.longTip, GEO.longHalfWidth);
        } else if (i === 3 || i === 9) {
            fillCapsule(cr, GEO.barInner, GEO.outer, GEO.barHalfWidth);
        } else {
            fillPlume(cr, GEO.outer, GEO.shortLength, GEO.shortHalfWidth);
        }
        cr.restore();
    }
}

function fillArrowHead(cr, xTip, length, halfWidth, notch) {
    const xBack = xTip - length;
    const xNotch = xTip - length * (1 - notch);

    cr.newPath();
    cr.moveTo(xTip, 0);
    cr.lineTo(xBack, -halfWidth);
    cr.curveTo(xBack + length * 0.16, -halfWidth * 0.45,
               xNotch - length * 0.08, -halfWidth * 0.20,
               xNotch, 0);
    cr.curveTo(xNotch - length * 0.08, halfWidth * 0.20,
               xBack + length * 0.16, halfWidth * 0.45,
               xBack, halfWidth);
    cr.closePath();
    cr.fill();
}

function drawMinuteHand(cr, angle) {
    cr.save();
    cr.rotate(angle - Math.PI / 2);
    cr.setLineWidth(0.0075);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.moveTo(0, 0);
    cr.lineTo(GEO.minuteLength - 0.022, 0);
    cr.stroke();
    fillArrowHead(cr, GEO.minuteLength, 0.027, 0.0105, 0.42);
    cr.restore();
}

function fillBead(cr, cx, rx, ry) {
    cr.newPath();
    cr.moveTo(cx - rx, 0);
    cr.curveTo(cx - rx * 0.35, -ry, cx + rx * 0.35, -ry, cx + rx, 0);
    cr.curveTo(cx + rx * 0.35, ry, cx - rx * 0.35, ry, cx - rx, 0);
    cr.closePath();
    cr.fill();
}

// The hour hand: shaft, two lozenge beads, a three-petal gothic finial
// (central leaf with two swept-back horns) and a detached spearhead bud at
// the very tip, echoing the reference sketch.
function drawHourHand(cr, angle) {
    cr.save();
    cr.rotate(angle - Math.PI / 2);

    const length = GEO.hourLength;
    const budLength = 0.031;
    const budGap = 0.0055;
    const bodyLength = 0.050;
    const xBudTip = length;
    const xBodyTip = xBudTip - budLength - budGap;
    const xBodyBase = xBodyTip - bodyLength;
    const hornHalfHeight = 0.042;

    // Shaft.
    cr.setLineWidth(0.0090);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.moveTo(0, 0);
    cr.lineTo(xBodyBase - 0.018, 0);
    cr.stroke();

    // Two beads behind the finial.
    fillBead(cr, xBodyBase - 0.006, 0.0065, 0.0068);
    fillBead(cr, xBodyBase - 0.0225, 0.0065, 0.0068);

    // Central leaf.
    const leafMax = 0.0100;
    const leafBase = 0.0060;
    cr.newPath();
    cr.moveTo(xBodyTip, 0);
    cr.curveTo(xBodyTip - 0.010, -leafMax * 0.55,
               xBodyTip - 0.023, -leafMax,
               xBodyTip - 0.030, -leafMax * 0.94);
    cr.curveTo(xBodyBase + 0.012, -leafBase * 1.25,
               xBodyBase + 0.004, -leafBase,
               xBodyBase, -leafBase * 0.75);
    cr.curveTo(xBodyBase - 0.003, -leafBase * 0.30,
               xBodyBase - 0.003, leafBase * 0.30,
               xBodyBase, leafBase * 0.75);
    cr.curveTo(xBodyBase + 0.004, leafBase,
               xBodyBase + 0.012, leafBase * 1.25,
               xBodyTip - 0.030, leafMax * 0.94);
    cr.curveTo(xBodyTip - 0.023, leafMax,
               xBodyTip - 0.010, leafMax * 0.55,
               xBodyTip, 0);
    cr.closePath();
    cr.fill();

    // Swept-back side horns.
    const xHornTip = xBodyBase - 0.001;
    for (const side of [-1, 1]) {
        cr.newPath();
        cr.moveTo(xBodyTip - 0.0270, side * 0.0060);
        cr.curveTo(xBodyTip - 0.0180, side * 0.0170,
                   xHornTip + 0.0140, side * hornHalfHeight * 0.90,
                   xHornTip, side * hornHalfHeight);
        cr.curveTo(xHornTip, side * hornHalfHeight * 0.66,
                   xHornTip + 0.0100, side * hornHalfHeight * 0.40,
                   xHornTip + 0.0180, side * 0.0100);
        cr.curveTo(xBodyBase + 0.0140, side * 0.0040,
                   xBodyBase + 0.0040, side * 0.0010,
                   xBodyBase - 0.0010, 0);
        cr.closePath();
        cr.fill();
    }

    // Detached bud at the tip.
    cr.newPath();
    cr.moveTo(xBudTip, 0);
    cr.curveTo(xBudTip - 0.007, -0.0040,
               xBudTip - 0.016, -0.0088,
               xBudTip - 0.021, -0.0088);
    cr.curveTo(xBudTip - 0.025, -0.0062,
               xBudTip - 0.028, -0.0024,
               xBudTip - budLength, 0);
    cr.curveTo(xBudTip - 0.028, 0.0024,
               xBudTip - 0.025, 0.0062,
               xBudTip - 0.021, 0.0088);
    cr.curveTo(xBudTip - 0.016, 0.0088,
               xBudTip - 0.007, 0.0040,
               xBudTip, 0);
    cr.closePath();
    cr.fill();

    cr.restore();
}

class GothicAnalogClock extends Desklet.Desklet {
    constructor(metadata, desklet_id) {
        super(metadata, desklet_id);

        this._timerId = 0;
        this._hour = -1;
        this._minute = -1;
        this._hourAngle = 0;
        this._minuteAngle = 0;
        this._rgba = [1, 1, 1, 1];
        this._opacity = 1;

        // Bound to the schema keys below.
        this.color = DEFAULT_COLOR;
        this.size = DEFAULT_SIZE;
        this.transparency = 0;

        this._area = new St.DrawingArea({
            style_class: "gothic-analog-clock",
            width: DEFAULT_SIZE,
            height: DEFAULT_SIZE,
        });
        this._area.connect("repaint", area => this._repaint(area));
        this.setContent(this._area);

        this.settings = new Settings.DeskletSettings(this, this.metadata["uuid"], desklet_id);
        this.settings.bind("color", "color", () => this._applySettings());
        this.settings.bind("size", "size", () => this._applySettings());
        this.settings.bind("transparency", "transparency", () => this._applySettings());

        this._updateTime();
        this._applySettings();
    }

    on_desklet_added_to_desktop() {
        this._scheduleNextTick();
    }

    on_desklet_removed() {
        if (this._timerId) {
            GLib.source_remove(this._timerId);
            this._timerId = 0;
        }
    }

    _applySettings() {
        const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(Number(this.size) || DEFAULT_SIZE)));
        const transparency = Math.max(0, Math.min(100, Number(this.transparency) || 0));
        this._rgba = parseColor(this.color);
        this._opacity = clamp01(this._rgba[3] * (1 - transparency / 100));
        this._area.set_size(size, size);
        this.actor.queue_relayout();
        this._area.queue_repaint();
    }

    _updateTime() {
        const now = GLib.DateTime.new_now_local();
        const hour = now.get_hour();
        const minute = now.get_minute();
        if (hour === this._hour && minute === this._minute) {
            return false;
        }

        this._hour = hour;
        this._minute = minute;
        this._minuteAngle = minute * Math.PI / 30;
        this._hourAngle = ((hour % 12) + minute / 60) * Math.PI / 6;
        return true;
    }

    _scheduleNextTick() {
        if (this._timerId) {
            GLib.source_remove(this._timerId);
            this._timerId = 0;
        }

        // Wake up just after the next real-time minute boundary. The clock is
        // redrawn from the current local time on every tick, so it cannot drift.
        const now = GLib.get_real_time(); // microseconds since the epoch
        const nextMinute = (Math.floor(now / 60000000) + 1) * 60000000;
        const delayMs = Math.max(25, Math.ceil((nextMinute - now) / 1000));

        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delayMs, () => {
            this._timerId = 0;
            if (this._updateTime()) {
                this._area.queue_repaint();
            }
            this._scheduleNextTick();
            return GLib.SOURCE_REMOVE;
        });
    }

    _repaint(area) {
        const [width, height] = area.get_surface_size();
        const side = Math.min(width, height);
        const cr = area.get_context();

        try {
            cr.save();
            cr.translate(width / 2, height / 2);
            cr.scale(side, side);
            const [red, green, blue] = this._rgba;
            cr.setSourceRGB(red, green, blue);

            // Draw the clock into an opaque group so the hub ornament fully
            // covers the hands beneath it, then fade the finished group once.
            // This keeps the hands hidden no matter how transparent the clock is.
            cr.pushGroup();
            drawDial(cr);
            drawHourHand(cr, this._hourAngle);
            drawMinuteHand(cr, this._minuteAngle);
            fillOrnament(cr);
            cr.popGroupToSource();
            cr.paintWithAlpha(this._opacity);
            cr.restore();
        } finally {
            cr.$dispose();
        }
    }
}

function main(metadata, desklet_id) {
    return new GothicAnalogClock(metadata, desklet_id);
}
