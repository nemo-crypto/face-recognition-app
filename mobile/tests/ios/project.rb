require 'xcodeproj'
project = Xcodeproj::Project.new(File.join(ARGV.fetch(0),'LabSmoke.xcodeproj'))
target = project.new_target(:ui_test_bundle, 'LabSmoke', :ios, '16.4')
target.add_file_references([project.new_file(File.expand_path('LabTests.swift', __dir__))])
target.build_configurations.each do |config|
  config.build_settings['SWIFT_ACTIVE_COMPILATION_CONDITIONS'] = 'RUN_GO' if ENV['RUN_GO'] == '1'
  config.build_settings.merge!({
    'PRODUCT_BUNDLE_IDENTIFIER' => 'com.nemocrypto.facestudio.smoke',
    'SWIFT_VERSION' => '5.0',
    'GENERATE_INFOPLIST_FILE' => 'YES'
  })
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(target)
scheme.add_test_target(target)
scheme.save_as(project.path, 'LabSmoke', true)
