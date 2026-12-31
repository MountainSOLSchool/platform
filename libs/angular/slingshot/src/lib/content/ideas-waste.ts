import type { Idea } from '../model';

export const WASTE_IDEAS: Idea[] = [
    {
        id: 'lunch',
        topic: 'waste',
        name: 'School food waste',
        fact: 'Food is the biggest part of what goes into US landfills. In 2018 it was about 24 percent of the total.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/facts-and-figures-about-materials-waste-and-recycling/national-overview-facts-and-figures-materials',
        },
        look: [
            'How full is the cafeteria bin after lunch?',
            'What gets thrown out unopened?',
            'Ask ten people why they threw it out. What do they say?',
        ],
        fixes: [
            'Ask for a share table for unopened food. West Virginia counties are supposed to have a plan for them.',
            'Set up compost bins and a team to run them',
            'Weigh the lunch trash for a week and post the number',
        ],
        videos: [
            {
                youtubeId: 'MYZ3cyrghX0',
                title: 'Detroit students cut waste on campus',
                by: 'WDIV Detroit',
                seconds: 167,
            },
            {
                youtubeId: 'Bs8AQHAZQNs',
                title: 'Composting at Troy High School',
                by: 'Troy School District',
                seconds: 248,
            },
            {
                youtubeId: 'KUtgrUAyNPI',
                title: 'High school students launch a composting program',
                by: 'WCVB Channel 5 Boston',
                seconds: 142,
            },
            {
                youtubeId: 'sEyRXcQRacc',
                title: 'How share tables work in New York City schools',
                by: 'NYC Public Schools',
                seconds: 100,
            },
        ],
    },
    {
        id: 'shirt',
        topic: 'waste',
        name: 'Clothing waste',
        fact: 'In 2018, about 9 million tons of clothes and shoes went to US landfills. Only 13 percent got recycled.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/facts-and-figures-about-materials-waste-and-recycling/nondurable-goods-product-specific-data',
        },
        look: [
            'How many shirts do you own and never wear?',
            'Where do your old clothes go?',
            'What is in the lost and found right now?',
        ],
        fixes: [
            'Hold a clothing swap at school',
            'Run a repair table at lunch',
            'Try a month of buying nothing new',
        ],
        videos: [
            {
                youtubeId: 'tLfNUD0-8ts',
                title: 'The true cost of fast fashion',
                by: 'The Economist',
                seconds: 411,
            },
            {
                youtubeId: 'swtDAwRgFXU',
                title: 'How fast fashion is impacting the planet',
                by: 'ABC News',
                seconds: 557,
            },
            {
                youtubeId: 'AmmR_6z6V3Q',
                title: 'What is a clothing swap?',
                by: 'The Weather Network',
                seconds: 128,
            },
            {
                youtubeId: 'xKv4MOo0S4A',
                title: 'France will pay you to repair your clothes',
                by: 'France 24 English',
                seconds: 295,
            },
        ],
    },
    {
        id: 'phones',
        topic: 'waste',
        name: 'Old phones and electronics',
        fact: 'Recycling a million phones can bring back about 75 pounds of gold and 35,000 pounds of copper. In a drawer, that metal helps nobody.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/recycle/electronics-donation-and-recycling',
        },
        look: [
            'How many old phones are in your house?',
            'Why does everyone keep them?',
            'Where is the closest place that takes them?',
        ],
        fixes: [
            'Hold a phone drive with a recycler your county trusts',
            'Show people how to erase a phone before they give it away',
            'Find a group that fixes old phones for people who need one',
        ],
        videos: [
            {
                youtubeId: 'EzoQiqpwiUs',
                title: 'Where do old mobile phones go when they’re recycled?',
                by: 'CNA news, Singapore',
                seconds: 240,
            },
            {
                youtubeId: 'J6CL6xtIP58',
                title: 'Electronic waste is growing at record levels',
                by: 'CBS News',
                seconds: 347,
            },
            {
                youtubeId: 'vV2tWJHem5I',
                title: 'A less toxic way to get gold from old electronics',
                by: 'CBS Evening News',
                seconds: 151,
            },
            {
                youtubeId: '4GtWGHvX-rk',
                title: 'The tragic costs of e-waste',
                by: 'CBS Sunday Morning',
                seconds: 724,
            },
        ],
    },
    {
        id: 'bags',
        topic: 'waste',
        name: 'Plastic bags',
        fact: 'Only about 10 percent of plastic bags and wraps got recycled in the US in 2018. About 3 million tons went to landfills.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/facts-and-figures-about-materials-waste-and-recycling/frequent-questions-regarding-epas-facts-and',
        },
        look: [
            'How many bags are under your kitchen sink?',
            'How many bags can you spot in trees and along fences?',
            'How many people at the store bring their own?',
        ],
        fixes: [
            'Keep a box of free, borrowed bags at a local store',
            'Sew bags from old T-shirts and give them away',
            'Find out which stores near you take bags back, and ask where they go',
        ],
        videos: [
            {
                youtubeId: 'VXmYOJ2QAhU',
                title: 'What really happens to bags you return to the store?',
                by: 'ABC 7 Chicago',
                seconds: 268,
            },
            {
                youtubeId: '0wAPIeFu_HE',
                title: 'Inside America’s plastic bag recycling problem',
                by: 'ABC News',
                seconds: 604,
            },
            {
                youtubeId: '7CFE5tD1CCI',
                title: 'How does a recycling center work?',
                by: 'North Carolina state recycling program',
                seconds: 171,
            },
        ],
    },
    {
        id: 'paper',
        topic: 'waste',
        name: 'Paper waste at school',
        fact: 'Americans recycle about 68 percent of their paper and cardboard. Even so, about 17 million tons went to landfills in 2018.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/facts-and-figures-about-materials-waste-and-recycling/paper-and-paperboard-material-specific-data',
        },
        look: [
            'What is left at the printer at the end of the day?',
            'How many sheets in the bin are blank on one side?',
            'Where does your school’s recycling go?',
        ],
        fixes: [
            'Make notepads from paper used on one side',
            'Ask for two-sided printing to be the normal setting',
            'Put a paper bin next to every printer and empty it each week',
        ],
        videos: [
            {
                youtubeId: '_lsC0aXyY6g',
                title: 'How the biggest paper company makes cardboard boxes',
                by: 'Business Insider',
                seconds: 726,
            },
            {
                youtubeId: '4DZtBrFFTic',
                title: 'What happens to your paper recycling?',
                by: 'Bradford Council',
                seconds: 128,
            },
            {
                youtubeId: 'kMiRsXOjdrA',
                title: 'Inside a paper recycling plant',
                by: 'Pratt Industries',
                seconds: 233,
            },
            {
                youtubeId: '4YYZUnjwS4s',
                title: 'Students turn paper waste into fire starters',
                by: '13WMAZ',
                seconds: 133,
            },
        ],
    },
    {
        id: 'forks',
        topic: 'waste',
        name: 'Disposable forks and spoons',
        fact: 'In one 2018 cleanup, volunteers around the world found nearly 2 million plastic forks, knives and spoons on beaches and along water.',
        source: {
            name: 'Ocean Conservancy',
            url: 'https://oceanconservancy.org/newsroom/press-release/2019/09/03/ahead-34th-international-coastal-cleanup-ocean-conservancy-report-reveals-prevalence-plastic-cutlery-beaches-waterways/',
        },
        look: [
            'How many forks does your cafeteria throw out in one lunch?',
            'How many come in a plastic wrapper?',
            'Does your school have a dishwasher it could use?',
        ],
        fixes: [
            'Hold one plastic-free lunch day and count the difference',
            'Carry your own fork for a month and get friends to join',
            'Ask a restaurant to give out forks only when people want them',
        ],
        videos: [
            {
                youtubeId: '4VeITs7XYys',
                title: 'Plastic-free school lunch is spreading',
                by: 'WBNS 10TV',
                seconds: 96,
            },
            {
                youtubeId: 'UGKAMQ_8G8A',
                title: 'Students push for plastic-free lunch days',
                by: 'WHAS11',
                seconds: 166,
            },
            {
                youtubeId: '02U542K300A',
                title: 'Helping schools go back to reusables',
                by: 'StopWaste',
                seconds: 90,
            },
            {
                youtubeId: 'KlLBGf4Py3k',
                title: 'New Jersey makes plastic forks ask-first',
                by: '6abc Philadelphia',
                seconds: 124,
            },
            {
                youtubeId: 'eg-E1FtjaxY',
                title: 'The Story of a Spoon',
                by: 'Greenpeace International',
                seconds: 115,
            },
        ],
    },
    {
        id: 'batteries',
        topic: 'waste',
        name: 'Batteries in the trash',
        fact: 'Lithium-ion batteries can start fires in garbage trucks and at landfills. They should not go in the trash or the recycling bin.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/recycle/frequent-questions-lithium-ion-batteries',
        },
        look: [
            'How many things in your room have a battery inside?',
            'Where do people at school throw out dead ones?',
            'Which stores near you take them back?',
        ],
        fixes: [
            'Ask your school and a recycler to set up a safe drop-off day',
            'Show people how to tape the ends before drop-off',
            'Make a poster of things people forget have batteries',
        ],
        videos: [
            {
                youtubeId: 'TIls_wvV7DY',
                title: 'Battery fire risk and how to throw them out safely',
                by: '10 Tampa Bay News',
                seconds: 164,
            },
            {
                youtubeId: 'nezNmAADu5M',
                title: 'Why batteries catch fire in trash trucks',
                by: 'LOCAL 12',
                seconds: 82,
            },
            {
                youtubeId: 'Dbsdv1pwNaY',
                title: 'More garbage fires, likely from batteries',
                by: 'FOX 2 Detroit',
                seconds: 137,
            },
        ],
    },
    {
        id: 'repair',
        topic: 'waste',
        name: 'Repairing broken things',
        fact: 'In 2018, Americans got rid of about 2 million tons of small appliances, like toasters and hair dryers. Only about 6 percent got recycled.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/facts-and-figures-about-materials-waste-and-recycling/durable-goods-product-specific-data',
        },
        look: [
            'What is broken in your house right now?',
            'Who do you know who can fix things?',
            'What did you throw out that one small part could have saved?',
        ],
        fixes: [
            'Hold a fix-it night with people who know how',
            'Learn one repair and teach it to three friends',
            'Start a shelf of tools people can borrow',
        ],
        videos: [
            {
                youtubeId: 'RH8inZjH32Y',
                title: 'Repair cafes urge people to fix, not toss',
                by: 'Associated Press',
                seconds: 108,
            },
            {
                youtubeId: '4SDnOjqusgA',
                title: 'Oakland students repair school laptops',
                by: 'KQED News',
                seconds: 82,
            },
            {
                youtubeId: '9M68nw2kYqI',
                title: 'These students can repair your broken phone',
                by: 'iFixit',
                seconds: 273,
            },
            {
                youtubeId: 'cqVI2FZnTC0',
                title: 'Kingston Repair Cafe gives broken things new life',
                by: 'Innovation Trail',
                seconds: 223,
            },
        ],
    },
];
