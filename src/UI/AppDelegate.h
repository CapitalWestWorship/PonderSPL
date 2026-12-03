#pragma once
#import <Cocoa/Cocoa.h>
#import "MainWindowController.h"

// Latest PonderSPL release on GitHub, opened from the footer link and the Help menu.
static NSString *const kPonderGitHubURL = @"https://github.com/CapitalWestWorship/PonderSPL/releases/latest";

@interface AppDelegate : NSObject <NSApplicationDelegate> {
    MainWindowController *mainWindowController;
    BOOL isTerminating;
}

@property (nonatomic, assign) BOOL isTerminating;
+ (AppDelegate *)sharedDelegate;
- (void)openGitHub:(id)sender;

@end
