// Generates the PonderSPL brand assets from the Figtree Black font (SIL Open Font License):
//   ui/logo.svg             header/HUD wordmark: six tri-color bars building into "PonderSPL", text as outlines
//   resources/AppIcon.icns  app icon: mirrored ten-bar waveform with "PonderSPL" underneath
//   resources/AppIcon-1024.png  preview of the icon
// The font file is only used here at build time; it is never shipped inside the app.
//
// Build & run (from the project folder):
//   clang -fobjc-arc -framework Cocoa -framework CoreText scripts/make_brand.m -o build/make_brand && build/make_brand
#import <Cocoa/Cocoa.h>
#import <CoreText/CoreText.h>

static NSString *const kFontPath = @"resources/fonts/Figtree-Variable.ttf";

// Meter zone colors, same values as ui/style.css (--zone-green / --zone-yellow / --zone-red)
static const uint32_t GREEN = 0x10b981, AMBER = 0xf59e0b, RED = 0xef4444;

static NSColor *hex(uint32_t c) {
    return [NSColor colorWithSRGBRed:((c >> 16) & 0xff) / 255.0 green:((c >> 8) & 0xff) / 255.0 blue:(c & 0xff) / 255.0 alpha:1];
}

// Figtree is a variable font; pin the weight axis to 900 (Black).
static CTFontRef figtreeBlack(CGFloat size) {
    NSURL *url = [NSURL fileURLWithPath:kFontPath];
    CFArrayRef descs = CTFontManagerCreateFontDescriptorsFromURL((__bridge CFURLRef)url);
    if (!descs || CFArrayGetCount(descs) == 0) { fprintf(stderr, "Cannot load %s\n", kFontPath.UTF8String); exit(1); }
    CTFontDescriptorRef base = (CTFontDescriptorRef)CFArrayGetValueAtIndex(descs, 0);
    NSDictionary *attrs = @{ (id)kCTFontVariationAttribute: @{ @(0x77676874 /* 'wght' */): @900 } };
    CTFontDescriptorRef black = CTFontDescriptorCreateCopyWithAttributes(base, (__bridge CFDictionaryRef)attrs);
    CTFontRef font = CTFontCreateWithFontDescriptor(black, size, NULL);
    CFRelease(black);
    CFRelease(descs);
    return font;
}

// Outline of a string (baseline at y = 0, y up), with kerning and a little tightened tracking.
static CGPathRef textPath(CTFontRef font, NSString *text) {
    CGFloat tracking = -0.012 * CTFontGetSize(font);
    NSAttributedString *as = [[NSAttributedString alloc] initWithString:text attributes:@{
        (id)kCTFontAttributeName: (__bridge id)font, (id)kCTKernAttributeName: @(tracking) }];
    CTLineRef line = CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)as);
    CGMutablePathRef path = CGPathCreateMutable();
    CFArrayRef runs = CTLineGetGlyphRuns(line);
    for (CFIndex r = 0; r < CFArrayGetCount(runs); r++) {
        CTRunRef run = (CTRunRef)CFArrayGetValueAtIndex(runs, r);
        CTFontRef runFont = (CTFontRef)CFDictionaryGetValue(CTRunGetAttributes(run), kCTFontAttributeName);
        CFIndex n = CTRunGetGlyphCount(run);
        CGGlyph glyphs[n]; CGPoint pos[n];
        CTRunGetGlyphs(run, CFRangeMake(0, n), glyphs);
        CTRunGetPositions(run, CFRangeMake(0, n), pos);
        for (CFIndex i = 0; i < n; i++) {
            CGAffineTransform t = CGAffineTransformMakeTranslation(pos[i].x, pos[i].y);
            CGPathRef g = CTFontCreatePathForGlyph(runFont, glyphs[i], &t);
            if (g) { CGPathAddPath(path, NULL, g); CGPathRelease(g); }
        }
    }
    CFRelease(line);
    return path;
}

// ---------------------------------------------------------------- logo.svg
typedef struct { NSMutableString *d; CGFloat dx, flipY; } SVGCtx;
static void svgElement(void *info, const CGPathElement *e) {
    SVGCtx *c = (SVGCtx *)info;
    #define X(p) ((p).x + c->dx)
    #define Y(p) (c->flipY - (p).y)
    switch (e->type) {
        case kCGPathElementMoveToPoint:
            [c->d appendFormat:@"M%.2f %.2f", X(e->points[0]), Y(e->points[0])]; break;
        case kCGPathElementAddLineToPoint:
            [c->d appendFormat:@"L%.2f %.2f", X(e->points[0]), Y(e->points[0])]; break;
        case kCGPathElementAddQuadCurveToPoint:
            [c->d appendFormat:@"Q%.2f %.2f %.2f %.2f", X(e->points[0]), Y(e->points[0]), X(e->points[1]), Y(e->points[1])]; break;
        case kCGPathElementAddCurveToPoint:
            [c->d appendFormat:@"C%.2f %.2f %.2f %.2f %.2f %.2f", X(e->points[0]), Y(e->points[0]),
                X(e->points[1]), Y(e->points[1]), X(e->points[2]), Y(e->points[2])]; break;
        case kCGPathElementCloseSubpath:
            [c->d appendString:@"Z"]; break;
    }
}

static void writeLogoSVG(NSString *outPath) {
    CTFontRef font = figtreeBlack(100);
    CGFloat cap = CTFontGetCapHeight(font);
    CGPathRef text = textPath(font, @"PonderSPL");
    CGRect tb = CGPathGetPathBoundingBox(text);

    // Bars use the 28-unit design from v2.2 scaled so the tallest bar equals the cap height.
    CGFloat k = cap / 28.0;
    CGFloat barW = 3.4 * k, pitch = 6.0 * k;
    CGFloat heights[6] = { 8, 12, 16, 20, 24, 28 };
    uint32_t colors[6] = { GREEN, GREEN, AMBER, AMBER, RED, RED };
    CGFloat barsRight = 5 * pitch + barW;
    CGFloat gap = 2.6 * k;                       // same space as between the bars: logo and word read as one unit
    CGFloat textDX = barsRight + gap - tb.origin.x;

    // SVG coordinate system: y down, top = top of the tallest letter (the "d" ascender)
    CGFloat top = MAX(CGRectGetMaxY(tb), cap);
    CGFloat bottom = MIN(CGRectGetMinY(tb), 0);
    CGFloat width = textDX + CGRectGetMaxX(tb);
    CGFloat height = top - bottom;

    NSMutableString *svg = [NSMutableString string];
    [svg appendFormat:@"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 %.2f %.2f\" role=\"img\" aria-label=\"PonderSPL\">\n", width, height];
    for (int i = 0; i < 6; i++) {
        CGFloat h = heights[i] * k;
        CGFloat yCenter = top - cap / 2;         // bars centered on the capital letters
        [svg appendFormat:@"  <rect x=\"%.2f\" y=\"%.2f\" width=\"%.2f\" height=\"%.2f\" rx=\"%.2f\" fill=\"#%06x\"/>\n",
            i * pitch, yCenter - h / 2, barW, h, barW / 2, colors[i]];
    }
    SVGCtx ctx = { [NSMutableString string], textDX, top };
    CGPathApply(text, &ctx, svgElement);
    [svg appendFormat:@"  <path fill=\"#ffffff\" d=\"%@\"/>\n</svg>\n", ctx.d];
    [svg writeToFile:outPath atomically:YES encoding:NSUTF8StringEncoding error:nil];
    printf("wrote %s (%.0f x %.0f)\n", outPath.UTF8String, width, height);

    CGPathRelease(text);
    CFRelease(font);
}

// ---------------------------------------------------------------- app icon
static NSBitmapImageRep *renderIcon(int px) {
    NSBitmapImageRep *rep = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:NULL pixelsWide:px pixelsHigh:px
        bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO colorSpaceName:NSCalibratedRGBColorSpace
        bytesPerRow:0 bitsPerPixel:0];
    rep.size = NSMakeSize(px, px);
    [NSGraphicsContext saveGraphicsState];
    NSGraphicsContext *gc = [NSGraphicsContext graphicsContextWithBitmapImageRep:rep];
    [NSGraphicsContext setCurrentContext:gc];
    CGFloat s = px / 1024.0;   // design on a 1024 grid

    // macOS icon tile: 824pt square inset 100pt
    NSRect tile = NSMakeRect(100 * s, 100 * s, 824 * s, 824 * s);
    NSBezierPath *bg = [NSBezierPath bezierPathWithRoundedRect:tile xRadius:185 * s yRadius:185 * s];
    NSGradient *g = [[NSGradient alloc] initWithStartingColor:hex(0x1b2130) endingColor:hex(0x0d1117)];
    [g drawInBezierPath:bg angle:-90];
    [hex(0x2b3342) setStroke];
    bg.lineWidth = 4 * s;
    [bg stroke];

    // The header logo's bar ramp, mirrored: green green amber amber red | red amber amber green green
    const int N = 10;
    CGFloat ratios[N]  = { 0.33, 0.50, 0.67, 0.83, 1.00, 1.00, 0.83, 0.67, 0.50, 0.33 };
    uint32_t colors[N] = { GREEN, GREEN, AMBER, AMBER, RED, RED, AMBER, AMBER, GREEN, GREEN };
    CGFloat barW = 36 * s, barGap = 30 * s, maxH = 400 * s;
    CGFloat waveW = N * barW + (N - 1) * barGap;
    CGFloat waveLeft = NSMidX(tile) - waveW / 2;
    CGFloat waveMid = NSMinY(tile) + 824 * s * 0.58;
    for (int i = 0; i < N; i++) {
        CGFloat h = maxH * ratios[i];
        NSRect r = NSMakeRect(waveLeft + i * (barW + barGap), waveMid - h / 2, barW, h);
        [hex(colors[i]) setFill];
        [[NSBezierPath bezierPathWithRoundedRect:r xRadius:barW / 2 yRadius:barW / 2] fill];
    }

    // "PonderSPL" underneath in Figtree Black. Skipped at tiny sizes where it can't be read.
    if (px >= 64) {
        CTFontRef font = figtreeBlack(118 * s);
        CGPathRef text = textPath(font, @"PonderSPL");
        CGRect tb = CGPathGetPathBoundingBox(text);
        CGFloat textBottom = NSMinY(tile) + 824 * s * 0.13;
        CGContextRef cg = gc.CGContext;
        CGContextSaveGState(cg);
        CGContextTranslateCTM(cg, NSMidX(tile) - CGRectGetMidX(tb), textBottom - CGRectGetMinY(tb));
        CGContextAddPath(cg, text);
        CGContextSetFillColorWithColor(cg, hex(0xf0f6fc).CGColor);
        CGContextFillPath(cg);
        CGContextRestoreGState(cg);
        CGPathRelease(text);
        CFRelease(font);
    }

    [NSGraphicsContext restoreGraphicsState];
    return rep;
}

static int writeIcon(NSString *outDir) {
    NSString *iconset = [NSTemporaryDirectory() stringByAppendingPathComponent:@"AppIcon.iconset"];
    [[NSFileManager defaultManager] removeItemAtPath:iconset error:nil];
    [[NSFileManager defaultManager] createDirectoryAtPath:iconset withIntermediateDirectories:YES attributes:nil error:nil];

    int sizes[5] = { 16, 32, 128, 256, 512 };
    for (int i = 0; i < 5; i++) {
        for (int scale = 1; scale <= 2; scale++) {
            int px = sizes[i] * scale;
            NSString *name = scale == 1 ? [NSString stringWithFormat:@"icon_%dx%d.png", sizes[i], sizes[i]]
                                        : [NSString stringWithFormat:@"icon_%dx%d@2x.png", sizes[i], sizes[i]];
            NSData *png = [renderIcon(px) representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
            [png writeToFile:[iconset stringByAppendingPathComponent:name] atomically:YES];
        }
    }
    [[renderIcon(1024) representationUsingType:NSBitmapImageFileTypePNG properties:@{}]
        writeToFile:[outDir stringByAppendingPathComponent:@"AppIcon-1024.png"] atomically:YES];

    NSTask *t = [NSTask launchedTaskWithLaunchPath:@"/usr/bin/iconutil"
        arguments:@[@"-c", @"icns", iconset, @"-o", [outDir stringByAppendingPathComponent:@"AppIcon.icns"]]];
    [t waitUntilExit];
    printf("iconutil exit %d\n", t.terminationStatus);
    return t.terminationStatus;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        writeLogoSVG(@"ui/logo.svg");
        return writeIcon(@"resources");
    }
}
