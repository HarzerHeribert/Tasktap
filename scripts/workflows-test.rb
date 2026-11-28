# Exercise the release decisions with a temporary config and GitHub's output files.
require 'yaml'
require 'tmpdir'
require 'fileutils'
require 'open3'
require 'minitest/autorun'

# Let Dir.mktmpdir's ensure block run when the test runner is interrupted.
%w[HUP TERM].each { |signal| Signal.trap(signal) { raise Interrupt, signal } } unless Gem.win_platform?

class WorkflowTest < Minitest::Test
  def jobs(name)
    YAML.load_file(File.join(__dir__, "../.github/workflows/#{name}.yml")).fetch('jobs')
  end

  def steps
    jobs('release').fetch('plan').fetch('steps')
  end

  def run_step(step, dir, env = {})
    Open3.capture2e(env, 'bash', '-eu', '-o', 'pipefail', '-c', step.fetch('run'), chdir: dir)
  end

  def test_only_a_pushed_tag_creates_a_draft
    plan = steps.find { |s| s['id'] == 'plan' }
    [
      ['workflow_dispatch', 'tag', 'false', 'false', 'false'],
      ['workflow_dispatch', 'tag', 'true', 'true', 'false'],
      ['push', 'branch', 'false', 'false', 'false'],
      ['push', 'tag', 'false', 'true', 'true']
    ].each do |event, ref, rehearse, sign, publish|
      Dir.mktmpdir do |dir|
        FileUtils.mkdir(File.join(dir, 'host'))
        File.write(File.join(dir, 'host/tauri.conf.json'), '{"version":"1.2.3"}')
        output = File.join(dir, 'outputs')
        log, status = run_step(plan, dir, 'GITHUB_EVENT_NAME' => event, 'GITHUB_REF_TYPE' => ref,
          'GITHUB_REF_NAME' => 'v1.2.4', 'REHEARSE' => rehearse, 'GITHUB_OUTPUT' => output,
          'GITHUB_STEP_SUMMARY' => File.join(dir, 'summary'))
        assert status.success?, log
        values = File.readlines(output, chomp: true).map { |s| s.split('=', 2) }.to_h
        assert_equal [sign, publish], values.values_at('sign', 'publish'), [event, ref, rehearse].join(' ')
      end
    end
  end

  def test_a_signed_run_stops_if_the_config_omits_the_update_key
    step = steps.find { |s| s['name'].to_s.include?("updater's public key") }
    Dir.mktmpdir do |dir|
      FileUtils.mkdir(File.join(dir, 'host'))
      File.write(File.join(dir, 'host/tauri.conf.json'), '{"plugins":{"updater":{}}}')
      _, status = run_step(step, dir)
      refute status.success?, 'Accepted a missing signing key'
    end
  end

  def test_a_green_run_for_a_previous_commit_is_still_waiting
    script = File.expand_path('ci.sh', __dir__)
    Dir.mktmpdir do |dir|
      File.write(File.join(dir, 'git'), "#!/bin/sh\necho abc1234\n")
      File.write(File.join(dir, 'gh'), <<~'SH')
        #!/bin/sh
        if [ "$2" = list ]; then
          printf '{"databaseId":1,"headSha":"%s","status":"completed","conclusion":"success"}\n' "$RUN_SHA"
        else
          echo '{"jobs":[]}'
        fi
      SH
      %w[gh git].each { |file| File.chmod(0755, File.join(dir, file)) }
      env = { 'PATH' => "#{dir}:#{ENV.fetch('PATH')}" }
      [['def5678', 2], ['abc1234', 0]].each do |sha, expected|
        output, status = Open3.capture2e(env.merge('RUN_SHA' => sha), 'bash', script, 'review', chdir: dir)
        assert_equal expected, status.exitstatus, output
      end
    end
  end

  def test_the_scripts_ship_source_without_python_caches
    root = File.expand_path('..', __dir__)
    caches, status = Open3.capture2e('git', 'ls-files', '--', ':(glob)scripts/**/*.pyc', chdir: root)
    assert status.success?, caches
    assert_empty caches
    _, ignored = Open3.capture2e('git', 'check-ignore', '--no-index', 'scripts/__pycache__/build-site.cpython-314.pyc', chdir: root)
    assert ignored.success?
  end

  def test_a_failed_host_or_smoke_check_blocks_the_site
    pipeline = jobs('verify-and-publish')
    pending = ['deploy']
    needed = []
    until pending.empty?
      job = pending.pop
      next if needed.include?(job)
      needed << job
      pending.concat(Array(pipeline.fetch(job)['needs']))
    end
    %w[interface site core host smoke].each { |job| assert_includes needed, job }
  end
end
