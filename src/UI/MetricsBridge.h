#pragma once
#import <Foundation/Foundation.h>
#include "SPLEngine.h"
#import "CSVLogger.h"

// Builds the JSON-ready metrics dictionary sent to both the main window and the HUD,
// so every tile type (including RTA and History) works identically in both.
NSDictionary *PonderMetricsPayload(const SPLMetrics &m, const LogStatus &log);

// Serializes a payload to a JSON string (nil on failure).
NSString *PonderJSONString(id object);
