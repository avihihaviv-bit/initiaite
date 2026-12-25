Pod::Spec.new do |s|
  s.name           = 'WakeSpeech'
  s.version        = '1.0.0'
  s.summary        = 'Speech recognition for WAKE AI'
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'WAKE AI'
  s.homepage       = 'https://github.com/avihihaviv-bit/initiaite'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/avihihaviv-bit/initiaite.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Speech', 'AVFoundation'
  s.source_files = '*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
