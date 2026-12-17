cask "aero-launcher" do
  arch arm: "AppleSilicon", intel: "Intel"
  version "2.1.0"
  sha256 arm:   "37b1ffe2feca836018333b62cf875e4c87f1a46925390b0253a02cf3d1d84ea0",
         intel: "763a6b0cfa23ca74e0e8e36fd23b1c21d21b7b458e24eefe52889f5230319b7b"

  url "https://github.com/cheddarcheecks/aero-launcher/releases/download/v#{version}/Aero-Launcher-Mac-#{arch}.zip"
  name "Aero Launcher"
  desc "Console-style game launcher for Steam and emulated games"
  homepage "https://github.com/cheddarcheecks/aero-launcher"

  app "Aero Launcher.app"

  caveats <<~EOS
    Aero Launcher isn't signed by Apple. The first time, right-click it in Applications and choose Open.
  EOS
end
