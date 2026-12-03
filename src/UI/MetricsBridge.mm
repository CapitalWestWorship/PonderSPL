#import "MetricsBridge.h"

static inline NSNumber *r1(double v) { return @(round(v * 10.0) / 10.0); }

NSDictionary *PonderMetricsPayload(const SPLMetrics &m, const LogStatus &log) {
    NSMutableDictionary *d = [NSMutableDictionary dictionaryWithCapacity:80];

    // Exponential time weightings: Fast 125 ms, Slow 1000 ms, Slow2 2000 ms
    d[@"LAF"] = r1(m.LAF);  d[@"LAS"] = r1(m.LAS);  d[@"LAS2"] = r1(m.LAS2);
    d[@"LCF"] = r1(m.LCF);  d[@"LCS"] = r1(m.LCS);  d[@"LCS2"] = r1(m.LCS2);
    d[@"LZF"] = r1(m.LZF);  d[@"LZS"] = r1(m.LZS);  d[@"LZS2"] = r1(m.LZS2);

    d[@"LAmax"] = r1(m.LAmax);  d[@"LAmin"] = r1(m.LAmin);
    d[@"LCmax"] = r1(m.LCmax);  d[@"LCpeak"] = r1(m.LCpeak);
    d[@"LZmax"] = r1(m.LZmax);  d[@"LZpeak"] = r1(m.LZpeak);

    d[@"CminusA"] = r1(m.CminusA);
    d[@"CminusA_Fast"] = r1(m.CminusA_Fast);

    // Leq windows for each weighting
    struct { const char *suffix; double a, c, z; } leqs[] = {
        {"1s",    m.LAeq_1s,    m.LCeq_1s,    m.LZeq_1s},
        {"5s",    m.LAeq_5s,    m.LCeq_5s,    m.LZeq_5s},
        {"10s",   m.LAeq_10s,   m.LCeq_10s,   m.LZeq_10s},
        {"30s",   m.LAeq_30s,   m.LCeq_30s,   m.LZeq_30s},
        {"1m",    m.LAeq_1m,    m.LCeq_1m,    m.LZeq_1m},
        {"5m",    m.LAeq_5m,    m.LCeq_5m,    m.LZeq_5m},
        {"10m",   m.LAeq_10m,   m.LCeq_10m,   m.LZeq_10m},
        {"15m",   m.LAeq_15m,   m.LCeq_15m,   m.LZeq_15m},
        {"total", m.LAeq_total, m.LCeq_total, m.LZeq_total},
    };
    for (const auto &l : leqs) {
        NSString *s = @(l.suffix);
        d[[@"LAeq_" stringByAppendingString:s]] = r1(l.a);
        d[[@"LCeq_" stringByAppendingString:s]] = r1(l.c);
        d[[@"LZeq_" stringByAppendingString:s]] = r1(l.z);
    }

    NSMutableArray *rta = [NSMutableArray arrayWithCapacity:31];
    for (int i = 0; i < 31; ++i) [rta addObject:r1(m.rta[i])];
    d[@"rta"] = rta;

    d[@"offset"] = r1(m.offset_dB);
    d[@"isLogging"] = @(log.isLogging);
    d[@"isPaused"] = @(log.isPaused);
    d[@"logRecords"] = @(log.recordCount);
    d[@"logElapsed"] = @(round(log.elapsedSeconds));
    d[@"logFormat"] = [NSString stringWithUTF8String:log.format.c_str()];
    d[@"preventSleep"] = @(log.preventSleep);
    return d;
}

NSString *PonderJSONString(id object) {
    NSData *json = [NSJSONSerialization dataWithJSONObject:object options:0 error:nil];
    return json ? [[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding] : nil;
}
