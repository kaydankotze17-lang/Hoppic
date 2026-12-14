import SwiftUI

@main
struct HopPicApp: App {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var syncModel = HopPicSyncModel()

    var body: some Scene {
        WindowGroup {
            ContentView(syncModel: syncModel)
                .preferredColorScheme(.dark)
        }
        .onChange(of: scenePhase) { phase in
            if phase == .active {
                syncModel.checkWebOtaSync(force: false)
            }
        }
    }
}
