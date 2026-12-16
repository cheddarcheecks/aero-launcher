cask "aero-launcher" do
  arch arm: "AppleSilicon", intel: "Intel"
  version "2.0.0"
  sha256 arm:   "ea9df00860783cd1d3b370720743ca18b40a8cd7fb98eaea0b3c2a521ecc3520",
         intel: "2f1636d2f81c4bf8a59a47c7714a77344f461bf1803efb729bc7840ee2d0b23f"

  url "https://github.com/cheddarcheecks/aero-launcher/releases/download/v#{version}/Aero-Launcher-Mac-#{arch}.zip"
  name "Aero Launcher"
  desc "Console-style game launcher for Steam and emulated games"
  homepage "https://github.com/cheddarcheecks/aero-launcher"

  app "Aero Launcher.app"

  caveats <<~EOS
    Aero Launcher isn't signed by Apple. The first time, right-click it in Applications and choose Open.
  EOS
end
