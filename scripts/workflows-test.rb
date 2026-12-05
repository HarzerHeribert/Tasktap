# Exercise the release decisions with a temporary config and GitHub's output files.
require 'yaml'
require 'tmpdir'
require 'fileutils'
require 'open3'
require 'minitest/autorun'
require_relative 'ci-scope'

# Let Dir.mktmpdir's ensure block run when the test runner is interrupted.
%w[HUP TERM].each { |signal| Signal.trap(signal) { raise Interrupt, signal } } unless Gem.win_platform?

class WorkflowTest < Minitest::Test
  def jobs(name)
    YAML.safe_load(File.read(File.join(__dir__, "../.github/workflows/#{name}.yml")), aliases: true).fetch('jobs')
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
          echo '{"jobs":[{"name":"Mac pages (layout)","status":"completed","conclusion":"success","steps":[{"name":"Browser checks","conclusion":"success","startedAt":"2026-11-30T12:00:00Z","completedAt":"2026-11-30T12:01:07Z"}]},{"name":"Host on macOS (lint, release build)","status":"completed","conclusion":"skipped","steps":[]},{"name":"Align52 checks","status":"completed","conclusion":"success","steps":[]}]}'
        fi
      SH
      %w[gh git].each { |file| File.chmod(0755, File.join(dir, file)) }
      env = { 'PATH' => "#{dir}:#{ENV.fetch('PATH')}" }
      [['def5678', 2], ['abc1234', 0]].each do |sha, expected|
        output, status = Open3.capture2e(env.merge('RUN_SHA' => sha), 'bash', script, '--steps', 'review', chdir: dir)
        assert_equal expected, status.exitstatus, output
        assert_includes output, 'PASS  Mac pages (layout)'
        assert_includes output, 'Browser checks (67 s)'
        assert_includes output, 'SKIP  Host on macOS'
        assert_includes output, 'PASS  Align52 checks'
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

  # Playwright's wait in the page takes the Promise an async predicate returns as true at once: such a wait waits for
  # nothing. A check that waits for the service's answer asks again from the check itself.
  def test_no_page_check_waits_on_a_promise
    root = File.expand_path('..', __dir__)
    found = Dir[File.join(root, 'scripts', '*.cjs')].select { |file| File.read(file).match?(/waitForFunction\(\s*async\b/) }
    assert_empty found.map { |file| File.basename(file) }, 'A wait whose predicate is async'
  end

  def test_changed_paths_select_consumers
    ui = %w[behavior board interface workspace_pages host smoke]
    core = %w[core win_core mac_core]
    {
      'site/index.html' => %w[site], 'site/docs/index.html' => %w[site],
      'site/install.sh' => %w[site mac_install], 'site/install.ps1' => %w[site mac_install win_install],
      'ui/src/workspace.tsx' => ui + %w[site], 'core/src/lib.rs' => core + (ui - %w[interface workspace_pages]),
      'core/src/agents/pi.rs' => core + ui,
      'core/proto/samples/reply.json' => core + ui + %w[site],
      'host/src/frames.rs' => %w[host smoke], '.github/workflows/release.yml' => Scope::ALL,
      'ui/package-lock.json' => Scope::ALL, 'host/Cargo.lock' => Scope::ALL,
      'scripts/build-site.py' => Scope::ALL, 'host/scripts/build.sh' => Scope::ALL,
      'unclassified' => Scope::ALL
    }.each { |path, expected| assert_equal expected.sort, Scope.jobs_for(path).sort, path }
  end

  def test_first_rebuild_push_and_landing_the_same_commits_on_main
    Dir.mktmpdir do |dir|
      Dir.chdir(dir) do
        git = lambda do |*args|
          out, status = Open3.capture2e('git', *args)
          assert status.success?, out
          out.strip
        end
        git.call('init', '-q')
        git.call('config', 'user.name', 'CI')
        git.call('config', 'user.email', 'ci@example.invalid')
        git.call('commit', '-q', '--allow-empty', '-m', 'Base.')
        before = git.call('rev-parse', 'HEAD')
        git.call('update-ref', 'refs/remotes/origin/main', before)
        %w[host/src/font.rs site/index.html].each do |file|
          FileUtils.mkdir_p(File.dirname(file))
          File.write(file, "change\n")
          git.call('add', file)
          git.call('commit', '-qm', file)
        end
        head = git.call('rev-parse', 'HEAD')
        rebuild = Scope.base('push', 'refs/heads/rebuild-fast', '0' * 40, nil)
        assert_equal 'refs/remotes/origin/main', rebuild
        assert_equal rebuild, Scope.base('push', 'refs/heads/rebuild-fast', head, nil)
        expected = %w[host site smoke]
        git.call('checkout', '-qb', 'rebuild-test')
        git.call('branch', '-f', 'main', before)
        git.call('clone', '--no-local', '--depth=1', '-b', 'rebuild-test', '.', 'shallow')
        output_file = File.join(dir, 'scope-output')
        env = { 'GITHUB_EVENT_NAME' => 'push', 'GITHUB_REF' => 'refs/heads/rebuild-test', 'GITHUB_SHA' => head,
                'BEFORE' => '0' * 40, 'GITHUB_OUTPUT' => output_file }
        log, status = Open3.capture2e(env, 'ruby', File.join(__dir__, 'ci-scope.rb'), chdir: File.join(dir, 'shallow'))
        assert status.success?, log
        plan = JSON.parse(File.read(output_file).sub(/\Aplan=/, ''))
        assert_equal expected, plan.select { |_, v| v }.keys.sort
        # A local remote-tracking ref can also exist but point at yesterday's main.
        git.call('-C', 'shallow', 'update-ref', rebuild, head)
        File.write(output_file, '')
        log, status = Open3.capture2e(env, 'ruby', File.join(__dir__, 'ci-scope.rb'), chdir: File.join(dir, 'shallow'))
        assert status.success?, log
        assert_equal plan, JSON.parse(File.read(output_file).sub(/\Aplan=/, ''))
        assert_equal expected, Scope.plan(rebuild, head).select { |_, v| v }.keys.sort
        git.call('update-ref', 'refs/remotes/origin/main', head)
        main = Scope.base('push', 'refs/heads/main', before, nil)
        assert_equal before, main
        assert_equal expected, Scope.plan(main, head).select { |_, v| v }.keys.sort
        assert_equal before, Scope.base('pull_request', 'refs/pull/1/merge', nil, before)
        assert Scope.plan(Scope.base('workflow_dispatch', 'refs/heads/main', nil, nil), head).values.all?
        assert Scope.plan(nil, head).values.all?
        assert_empty Scope.plan(head, head).values.select { |v| v }
        # A rename out of a checked area must still count its deleted source.
        FileUtils.mkdir('ui')
        git.call('mv', 'host/src/font.rs', 'ui/font.ts')
        git.call('commit', '-qm', 'Move the source.')
        assert_equal (Scope.jobs_for('host/src/font.rs') | Scope.jobs_for('ui/font.ts')).sort,
          Scope.plan(head, 'HEAD').select { |_, v| v }.keys.sort
      end
    end
  end

  def test_one_required_check_covers_the_plan_before_publication
    pipeline = jobs('verify-and-publish')
    workers = Scope::ALL
    assert_equal ['checks'], pipeline.keys - workers - %w[changes deploy mac-line]
    pipeline.each_value do |job|
      refute_match(/, behavior and documentation$| build and notch geometry$/, job.fetch('name'))
    end
    rule = pipeline.fetch('checks')
    assert_equal ['checks'], pipeline.select { |_, job| job.fetch('name') == 'Align52 checks' }.keys
    assert_equal 'ubuntu-latest', rule.fetch('runs-on')
    assert_equal '${{ always() }}', rule.fetch('if')
    assert_equal (workers + ['changes']).sort, rule.fetch('needs').sort
    step = rule.fetch('steps').last
    assert_equal '${{ toJSON(needs) }}', step.fetch('env').fetch('NEEDS')
    assert_equal 'ruby scripts/ci-scope.rb verify', step.fetch('run')
    workers.each do |worker|
      assert_includes pipeline.fetch(worker).fetch('if'), "fromJSON(needs.changes.outputs.plan).#{worker}"
    end
    assert_equal %w[checks site], pipeline.fetch('deploy').fetch('needs').sort
    assert_equal ['deploy'], pipeline.fetch('mac-line').fetch('needs')
    # A change to the site alone skips every other worker, and a job after a skipped one is skipped unless it says
    # which results it stands on.
    publish = pipeline.fetch('deploy').fetch('if')
    ['!cancelled()', "needs.checks.result == 'success'", "needs.site.result == 'success'",
     "github.event_name != 'pull_request'", "github.ref == 'refs/heads/main'"].each { |part| assert_includes publish, part }
    line = pipeline.fetch('mac-line').fetch('if')
    ['!cancelled()', "needs.deploy.result == 'success'", "needs.deploy.outputs.published == 'true'"].each { |part| assert_includes line, part }
  end

  def test_check_rejects_missing_results_and_disagreements_with_the_plan
    [[], Scope::ALL, %w[site]].each do |selected|
      plan = Scope::ALL.to_h { |job| [job, selected.include?(job)] }
      needs = plan.to_h { |job, run| [job, { 'result' => run ? 'success' : 'skipped' }] }
      needs['changes'] = { 'result' => 'success', 'outputs' => { 'plan' => JSON.generate(plan) } }
      Scope.verify(needs)
      Scope::ALL.each do |job|
        assert_raises(RuntimeError, job) { Scope.verify(needs.reject { |id, _| id == job }) }
        assert_raises(KeyError, job) { Scope.verify(needs.merge(job => {})) }
        (%w[success skipped failure cancelled] - [needs[job]['result']]).each do |wrong|
          assert_raises(RuntimeError, "#{job} #{wrong}") { Scope.verify(needs.merge(job => { 'result' => wrong })) }
        end
      end
      %w[failure cancelled skipped].each do |result|
        assert_raises(RuntimeError) { Scope.verify(needs.merge('changes' => { 'result' => result })) }
      end
      assert_raises(KeyError) { Scope.verify(needs.reject { |job, _| job == 'changes' }) }
      assert_raises(KeyError) { Scope.verify(needs.merge('changes' => { 'result' => 'success' })) }
    end
  end

  def test_core_platforms_and_mac_worker_dependencies
    pipeline = jobs('verify-and-publish')
    assert_equal %w[ubuntu-latest windows-latest macos-26],
      %w[core win_core mac_core].map { |job| pipeline.fetch(job)['runs-on'] }
    %w[win_core mac_core].each { |job| assert_equal pipeline.fetch('core')['steps'], pipeline.fetch(job)['steps'] }
    # Each short early job has its own successor, leaving Board and Smoke their own slots.
    assert_includes pipeline.fetch('host')['needs'], 'site'
    assert_equal 'changes', pipeline.fetch('mac_core')['needs']
    assert_includes pipeline.fetch('workspace_pages')['needs'], 'mac_core'
    assert_includes pipeline.fetch('mac_install')['needs'], 'interface'
  end

  def test_only_registry_sources_are_sent_to_the_compiler_cache
    wrapper = File.join(__dir__, 'ci-rustc.sh')
    Dir.mktmpdir do |dir|
      %w[rustc sccache].each do |command|
        path = File.join(dir, command)
        File.write(path, "#!/bin/sh\necho #{command}\n")
        File.chmod(0755, path)
      end
      env = { 'PATH' => "#{dir}:#{ENV.fetch('PATH')}" }
      { '/cargo/registry/src/index/serde-1/src/lib.rs' => 'sccache', 'src/main.rs' => 'rustc',
        '/checkout/vendor/registry/src/example/src/lib.rs' => 'rustc', '/checkout/host/build.rs' => 'rustc',
        '/checkout/core/proto/src/lib.rs' => 'rustc' }.each do |source, expected|
        output, status = Open3.capture2e(env.merge('CARGO_HOME' => '/cargo'), wrapper, 'rustc', '--crate-name', 'example', source)
        assert status.success?, output
        assert_equal expected, output.strip, source
      end
    end
  end

  def test_a_full_run_fits_five_macs
    pipeline = jobs('verify-and-publish')
    macs = pipeline.keys.select { |job| pipeline.fetch(job)['runs-on'].start_with?('macos-') }
    ancestors = lambda do |job|
      parents = Array(pipeline.fetch(job)['needs'])
      parents | parents.flat_map { |parent| ancestors.call(parent) }
    end
    dependencies = macs.to_h { |job| [job, ancestors.call(job)] }
    possible = ->(group) { group.all? { |job| (dependencies.fetch(job) & group).empty? } }
    assert macs.combination(5).any?(&possible)
    assert_nil macs.combination(6).find(&possible), 'Six Mac jobs can run together'
  end

  def test_page_groups_run_the_full_inventory_once
    pipeline = jobs('verify-and-publish')
    groups = %w[interface workspace_pages].map do |job|
      worker = pipeline.fetch(job)
      assert(worker.fetch('steps').any? { |step| step['run'] == 'scripts/ci-pages.sh "$GROUP"' })
      worker.fetch('env').fetch('GROUP')
    end
    assert_equal %w[layout workspace-pages], groups
    assert(jobs('verify-and-publish').fetch('board').fetch('steps').any? { |step| step['run'] == 'scripts/ci-pages.sh integration' })
    Dir.mktmpdir do |dir|
      FileUtils.mkdir_p(File.join(dir, 'scripts'))
      FileUtils.mkdir_p(File.join(dir, 'ui/dist'))
      %w[ci-pages.sh ui-check.sh test-folder.sh].each { |name| FileUtils.cp(File.join(__dir__, name), File.join(dir, 'scripts')) }
      File.write(File.join(dir, 'node'), <<~'SH')
        #!/bin/sh
        if [ "$1" = scripts/fixture-core.cjs ]; then
          echo 'fixture-core.cjs' >> "$INVENTORY"
          echo "$RUNNER_TEMP/fixture/align52"
        else
          case "$1" in
            scripts/flat-check.cjs|scripts/tools-check.cjs|scripts/countdown-check.cjs)
              [ "$ALIGN52_FIXTURE_CORE" = "$RUNNER_TEMP/fixture/align52" ] || exit 1 ;;
          esac
          echo "$(basename "$1") ${TEXT:-} $2 $3" >> "$INVENTORY"
        fi
        [ "$1" != "scripts/${BREAK_CHECK:-none}.cjs" ]
      SH
      File.chmod(0755, File.join(dir, 'node'))
      inventory = File.join(dir, 'inventory')
      env = { 'PATH' => "#{dir}:#{ENV.fetch('PATH')}", 'INVENTORY' => inventory, 'RUNNER_TEMP' => dir }
      (groups.map { |group| [group] } + [['integration'], ['behavior']]).each do |args|
        before = File.exist?(inventory) ? File.size(inventory) : 0
        output, status = Open3.capture2e(env, 'bash', 'scripts/ci-pages.sh', *args, chdir: dir)
        assert status.success?, output
        next if args.first == 'behavior'
        checks = File.read(inventory, nil, before).lines.map { |line| line.split.first }
        assert_empty checks & %w[state-pictures.cjs states-check.cjs], 'No lane makes the craft pictures'
        if args.first == 'integration'
          assert_equal 'fixture-core.cjs', checks.first
          assert_equal 'countdown-check.cjs', checks.last
        end
        assert_equal args.first == 'layout', checks.include?('type-check.cjs')
      end
      calls = File.readlines(inventory, chomp: true).map(&:split)
      expected = %w[fixture-core media-range-check media-canary-check flat-check models-check windows-check motion-pages instrument-shots
        settings-rows-check late-cleanup-check starting-check words-check part-view-check part-delivery-shots vision-build-check
        z-shell-check rows-check closing-check composer-check type-check earlier-check project-registry-check same-page-service test-folder-check
        value-check motion-check frames-check record-check look-project-check]
      both = %w[connection-check terminal-controls-check window-join-check outline-check part-canvas-check beside-check rules-check keys-check depth-check arrivals-check two-drawings-check document-check proof-check name-reveal-check statistics-check]
      webkit_only = %w[tools-check board-hands-check challenge-check packages-check countdown-check same-page-check one-entry-check]
      assert_equal (expected + both + both + webkit_only).map { |file| file + '.cjs' }.sort, calls.map(&:first).sort
      both.each do |file|
        assert_equal [[], ['--webkit']], calls.select { |row| row.first == file + '.cjs' }.map { |row| row.drop(1) }.sort
      end
      webkit_only.each do |file|
        assert_equal [['--webkit']], calls.select { |row| row.first == file + '.cjs' }.map { |row| row.drop(1) }
      end
      File.write(inventory, '')
      _, status = Open3.capture2e(env.merge('BREAK_CHECK' => 'fixture-core'), 'bash', 'scripts/ci-pages.sh', 'integration', chdir: dir)
      refute status.success?
      assert_equal ['fixture-core.cjs'], File.readlines(inventory, chomp: true)
      _, status = Open3.capture2e(env.merge('BREAK_CHECK' => 'flat-check'), 'bash', 'scripts/ci-pages.sh', 'integration', chdir: dir)
      refute status.success?, 'A failed background lane passed the group'
      _, status = Open3.capture2e(env.merge('BREAK_CHECK' => 'countdown-check'), 'bash', 'scripts/ci-pages.sh', 'integration', chdir: dir)
      refute status.success?, 'A failed countdown passed the group'
      File.write(inventory, '')
      _, status = Open3.capture2e(env.merge('BREAK_CHECK' => 'arrivals-check'), 'bash', 'scripts/ci-pages.sh', 'board', chdir: dir)
      refute status.success?, 'A mid-lane failing check passed its lane'
      refute_includes File.readlines(inventory, chomp: true), 'proof-check.cjs', 'A lane kept running after a failing check'
    end
  end

  def test_ci_pages_stops_a_hanging_check_and_names_it
    Dir.mktmpdir do |dir|
      FileUtils.mkdir_p(File.join(dir, 'scripts'))
      FileUtils.mkdir_p(File.join(dir, 'ui/dist'))
      %w[ci-pages.sh ui-check.sh test-folder.sh].each { |name| FileUtils.cp(File.join(__dir__, name), File.join(dir, 'scripts')) }
      File.write(File.join(dir, 'node'), <<~'SH')
        #!/bin/sh
        name="$(basename "$1" .cjs)"
        echo "working on $name"
        if [ "$name" = "${HANG_CHECK:-}" ]; then
          sleep 60 &
          echo "$!" > "$CHILD_PID_FILE"
          wait
        fi
      SH
      File.chmod(0755, File.join(dir, 'node'))

      # 1. Direct lane: a hanging check with args (--webkit) is stopped, named, and its child is cleaned up.
      child_pid_file = File.join(dir, 'child1.pid')
      env = {
        'PATH' => "#{dir}:#{ENV.fetch('PATH')}",
        'RUNNER_TEMP' => dir,
        'ALIGN52_CHECK_TIMEOUT' => '1',
        'HANG_CHECK' => 'countdown-check',
        'CHILD_PID_FILE' => child_pid_file,
      }
      started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
      output, status = Open3.capture2e(env, 'bash', 'scripts/ci-pages.sh', 'countdown', chdir: dir)
      elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started
      refute status.success?, "Hanging check should fail:
#{output}"
      assert_operator elapsed, :<, 10, "Hanging check was not stopped promptly (#{elapsed.round(1)}s):
#{output}"
      assert_includes output, 'START countdown-check --webkit'
      assert_includes output, 'working on countdown-check'
      assert_match(/TIMEOUT: countdown-check --webkit exceeded 1s limit/, output)
      child_pid = File.read(child_pid_file).strip.to_i
      assert_operator child_pid, :>, 0
      assert_raises(Errno::ESRCH, "Spawned child #{child_pid} survived timeout") { Process.kill(0, child_pid) }

      # 2. Paired group (rules inside ui-check.sh --rules beside workspace): streams live BEFORE the timeout and stops/names hung check.
      child_pid_file2 = File.join(dir, 'child2.pid')
      env2 = env.merge('ALIGN52_CHECK_TIMEOUT' => '2', 'HANG_CHECK' => 'value-check', 'CHILD_PID_FILE' => child_pid_file2)
      started2 = Process.clock_gettime(Process::CLOCK_MONOTONIC)
      saw_live_at = nil
      output2 = +''
      status2 = nil
      Open3.popen2e(env2, 'bash', 'scripts/ci-pages.sh', 'workspace-pages', chdir: dir) do |stdin, out_err, wait_thr|
        stdin.close
        out_err.each_line do |line|
          output2 << line
          if saw_live_at.nil? && line.include?('[rules] working on value-check')
            saw_live_at = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started2
          end
        end
        status2 = wait_thr.value
      end
      elapsed2 = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started2
      assert saw_live_at, "Never received live output from hanging check:\n#{output2}"
      assert_operator saw_live_at, :<, 1.5, "Output was buffered until timeout (#{saw_live_at.round(2)}s vs 2s limit):\n#{output2}"
      refute status2.success?, "Hanging rule check should fail the group:
#{output2}"
      assert_operator elapsed2, :<, 10, "Hanging rule check was not stopped promptly (#{elapsed2.round(1)}s):
#{output2}"
      assert_includes output2, '[rules] START value-check'
      assert_includes output2, '[rules] working on value-check'
      assert_match(/\[rules\] TIMEOUT: value-check exceeded 2s limit/, output2)
      child_pid2 = File.read(child_pid_file2).strip.to_i
      assert_operator child_pid2, :>, 0
      assert_raises(Errno::ESRCH, "Spawned child #{child_pid2} survived timeout") { Process.kill(0, child_pid2) }
    end
  end
end
