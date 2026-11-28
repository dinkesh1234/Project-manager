import { describe, expect, it } from 'vitest';
import { MAX_IDEA_LENGTH } from '@task-manager/shared';
import { z } from 'zod';
import { detectModulesFromIdea, generateProjectPlan } from '../planner/plannerEngine.js';

describe('Large Project Idea Support (1,000,000 chars)', () => {
  it('shared MAX_IDEA_LENGTH is 1,000,000', () => {
    expect(MAX_IDEA_LENGTH).toBe(1_000_000);
  });

  it('validates a 200,000-character idea without error', () => {
    const schema = z.object({
      idea: z.string().trim().min(1).max(MAX_IDEA_LENGTH),
    });
    const hugeIdea = 'A'.repeat(200_000);
    expect(() => schema.parse({ idea: hugeIdea })).not.toThrow();
  });

  it('planner scans a 200,000-character idea and detects keywords at the end', () => {
    const hugeIdea =
      '# Project Blueprint\n' +
      'Detail line\n'.repeat(16_000) +
      '\nIncludes real-time chat and stripe payment.';
    expect(hugeIdea.length).toBeGreaterThan(190_000);

    const detected = detectModulesFromIdea(hugeIdea, []);
    expect(detected).toContain('Chat');
    expect(detected).toContain('Payments');

    const plan = generateProjectPlan({ idea: hugeIdea, selectedModules: [] });
    expect(plan.tracks).toHaveLength(3);
  });
});
