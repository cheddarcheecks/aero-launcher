cask "aero-launcher" do
  arch arm: "AppleSilicon", intel: "Intel"
  version "2.2.0"
  sha256 arm:   "e7d91af909d704b27eed83fa48570df89ac0f49bf3c766feb23b1cdadece17b0",
         intel: "efe7bb3d97161efc8253dd6433d6ef357f3bb48dfa8db4cc4ee67335dc542717"

  url "https://github.com/cheddarcheecks/aero-launcher/releases/download/v#{version}/Aero-Launcher-Mac-#{arch}.zip"
  name "Aero Launcher"
  desc "Console-style game launcher for Steam and emulated games"
  homepage "https://github.com/cheddarcheecks/aero-launcher"

  app "Aero Launcher.app"

  caveats <<~EOS
    Aero Launcher isn't signed by Apple. The first time, right-click it in Applications and choose Open.
  EOS
end
