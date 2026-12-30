Pod::Spec.new do |s|
  s.name = 'OpenFitnessRest'
  s.version = '1.0.0'
  s.summary = 'The rest between two sets, on the lock screen and in the Dynamic Island'
  s.license = 'AGPL-3.0-or-later'
  s.author = 'the OpenFitness contributors'
  s.homepage = 'https://github.com/JAEKts/OpenFitness'
  s.source = { git: 'https://github.com/JAEKts/OpenFitness.git' }
  s.platforms = { ios: '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.resources = 'silence.wav'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
