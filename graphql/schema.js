import UserJobMatch from '../models/UserJobMatch.js';
import JobPlatform from '../models/JobPlatform.js';
import SearchProfile from '../models/SearchProfile.js';
import MasterResume from '../models/MasterResume.js';
import TailoredResume from '../models/TailoredResume.js';
import AppError from '../utils/AppError.js';

export const typeDefs = `#graphql
  type Contacts {
    hrName: String
    emails: [String!]!
    phones: [String!]!
    linkedinUrls: [String!]!
  }

  type AiExtractedJob {
    isProcessed: Boolean
    roleCategory: String
    mustHaveSkills: [String!]!
    niceToHaveSkills: [String!]!
    responsibilities: [String!]!
    atsKeywords: [String!]!
    contacts: Contacts
  }

  type JobPosting {
    id: ID!
    title: String!
    company: String!
    location: String!
    workMode: String
    sourceName: String
    applyUrl: String
    postedAt: String
    rawDescription: String
    aiExtracted: AiExtractedJob
  }

  type UserJobMatch {
    id: ID!
    matchScore: Int!
    matchedSkills: [String!]!
    missingSkills: [String!]!
    fitSummary: String
    trackerStatus: String!
    notes: String
    job: JobPosting
    tailoredResumeId: ID
    createdAt: String
  }

  type DashboardStats {
    totalMatches: Int!
    highMatches: Int!
    appliedCount: Int!
    interviewCount: Int!
    tailoredResumesCount: Int!
    activePlatformsCount: Int!
    activeProfilesCount: Int!
    masterResumesCount: Int!
  }

  type Query {
    dashboardStats: DashboardStats!
    jobMatches(status: String, minScore: Int, limit: Int): [UserJobMatch!]!
  }

  type Mutation {
    updateTrackerStatus(matchId: ID!, status: String!, notes: String): UserJobMatch!
  }
`;

export const resolvers = {
  Query: {
    dashboardStats: async (_parent, _args, context) => {
      if (!context.user) throw new AppError('Authentication required', 401);
      const userId = context.user._id;

      const [
        totalMatches,
        highMatches,
        appliedCount,
        interviewCount,
        tailoredResumesCount,
        activePlatformsCount,
        activeProfilesCount,
        masterResumesCount,
      ] = await Promise.all([
        UserJobMatch.countDocuments({ userId }),
        UserJobMatch.countDocuments({ userId, matchScore: { $gte: 80 } }),
        UserJobMatch.countDocuments({ userId, trackerStatus: 'applied' }),
        UserJobMatch.countDocuments({ userId, trackerStatus: 'interview' }),
        TailoredResume.countDocuments({ userId }),
        JobPlatform.countDocuments({
          $or: [{ ownerId: null }, { ownerId: userId }],
          isEnabled: true,
        }),
        SearchProfile.countDocuments({ userId, isActive: true }),
        MasterResume.countDocuments({ userId }),
      ]);

      return {
        totalMatches,
        highMatches,
        appliedCount,
        interviewCount,
        tailoredResumesCount,
        activePlatformsCount,
        activeProfilesCount,
        masterResumesCount,
      };
    },

    jobMatches: async (_parent, args, context) => {
      if (!context.user) throw new AppError('Authentication required', 401);
      const filter = {
        userId: context.user._id,
        matchScore: { $gte: args.minScore ?? 0 },
      };
      if (args.status && args.status !== 'all') filter.trackerStatus = args.status;

      const docs = await UserJobMatch.find(filter)
        .populate('jobId')
        .sort({ matchScore: -1, createdAt: -1 })
        .limit(Math.min(50, args.limit ?? 20));

      return docs.map((d) => ({
        id: String(d._id),
        matchScore: d.matchScore,
        matchedSkills: d.matchedSkills,
        missingSkills: d.missingSkills,
        fitSummary: d.fitSummary,
        trackerStatus: d.trackerStatus,
        notes: d.notes,
        tailoredResumeId: d.tailoredResumeId ? String(d.tailoredResumeId) : null,
        createdAt: d.createdAt?.toISOString(),
        job: d.jobId
          ? {
              id: String(d.jobId._id),
              title: d.jobId.title,
              company: d.jobId.company,
              location: d.jobId.location,
              workMode: d.jobId.workMode,
              sourceName: d.jobId.sourceName,
              applyUrl: d.jobId.applyUrl,
              postedAt: d.jobId.postedAt?.toISOString(),
              rawDescription: d.jobId.rawDescription,
              aiExtracted: d.jobId.aiExtracted,
            }
          : null,
      }));
    },
  },

  Mutation: {
    updateTrackerStatus: async (_parent, { matchId, status, notes }, context) => {
      if (!context.user) throw new AppError('Authentication required', 401);
      const doc = await UserJobMatch.findOneAndUpdate(
        { _id: matchId, userId: context.user._id },
        {
          $set: {
            trackerStatus: status,
            ...(notes !== undefined ? { notes } : {}),
            ...(status === 'applied' ? { appliedAt: new Date() } : {}),
          },
        },
        { new: true }
      ).populate('jobId');

      if (!doc) throw new AppError('Match not found', 404);
      return {
        id: String(doc._id),
        matchScore: doc.matchScore,
        matchedSkills: doc.matchedSkills,
        missingSkills: doc.missingSkills,
        fitSummary: doc.fitSummary,
        trackerStatus: doc.trackerStatus,
        notes: doc.notes,
        tailoredResumeId: doc.tailoredResumeId ? String(doc.tailoredResumeId) : null,
        createdAt: doc.createdAt?.toISOString(),
        job: null,
      };
    },
  },
};
