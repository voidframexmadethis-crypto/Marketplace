import { jsPDF } from 'jspdf';
import { Beat, License } from '../types';

interface LicenseeData {
  fullName: string;
  artistName: string;
  email: string;
}

interface ContractData {
  beat: Beat;
  licenseName: string;
  streamsLimit?: string | number;
  licensee: LicenseeData;
  transactionId: string;
  purchaseDate: string;
}

export const generateLicensePDF = (data: ContractData) => {
  const { beat, licenseName, streamsLimit, licensee, transactionId, purchaseDate } = data;
  const doc = new jsPDF();
  
  // Font Settings
  const primaryFont = 'helvetica';
  const margin = 20;
  const pageWidth = doc.internal.pageSize.getWidth();
  let yPos = 20;

  const addText = (text: string, size = 10, style = 'normal', color = [0, 0, 0]) => {
    doc.setFont(primaryFont, style);
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    
    const lines = doc.splitTextToSize(text, pageWidth - (margin * 2));
    doc.text(lines, margin, yPos);
    yPos += (lines.length * (size * 0.4)) + 5;
  };

  const addHeading = (text: string) => {
    yPos += 5;
    addText(text.toUpperCase(), 12, 'bold', [0, 0, 0]);
    doc.line(margin, yPos - 3, pageWidth - margin, yPos - 3);
    yPos += 2;
  };

  // Header
  doc.setFont(primaryFont, 'bold');
  doc.setFontSize(22);
  doc.text('LICENSE AGREEMENT', margin, yPos);
  yPos += 10;
  
  doc.setFontSize(10);
  doc.setFont(primaryFont, 'normal');
  doc.text(`Transaction ID: ${transactionId}`, margin, yPos);
  doc.text(`Date: ${purchaseDate}`, pageWidth - margin - 60, yPos);
  yPos += 15;

  // Parties
  addHeading('1. THE PARTIES');
  addText(`This License Agreement ("Agreement") is entered into on ${purchaseDate} by and between:`);
  addText(`LICENSOR: Pyrex spinna (hereinafter referred to as the "Producer")`);
  addText(`LICENSEE: ${licensee.fullName} a.k.a ${licensee.artistName} (${licensee.email}) (hereinafter referred to as the "Artist")`);

  // The Asset
  addHeading('2. THE MASTER');
  addText(`The Producer grants the Artist a license to the musical composition titled:`);
  addText(`TITLE: ${beat.title}`, 11, 'bold');
  addText(`FORMAT: Pristine High-Quality Master File (.m4a)`);

  // License Type & Usage
  addHeading(`3. ${licenseName.toUpperCase()} LICENSE TERMS`);
  
  const isExclusive = licenseName.toLowerCase().includes('exclusive');
  const isUnlimited = licenseName.toLowerCase().includes('unlimited');

  if (isExclusive) {
    addText('• EXCLUSIVE RIGHTS: The Artist is granted exclusive ownership of the Master recording. The Producer shall not license this work to any third party hereafter.');
    addText('• BUYOUT: This is a full master buyout license.');
    addText('• USAGE: Unlimited commercial recordings, unlimited streams, and unlimited broadcast rights.');
  } else {
    addText('• NON-EXCLUSIVE: This is a non-exclusive license. The Producer maintains the right to license the Master to other third parties.');
    const limit = isUnlimited ? 'Unlimited' : (streamsLimit || '50,000');
    addText(`• STREAMING LIMIT: The Artist is permitted up to ${limit} streams on digital platforms.`);
    addText(`• BROADCAST: ${isUnlimited ? 'Unlimited' : 'Limited'} synchronization and broadcast rights.`);
  }

  // Publishing & Splits
  addHeading('4. PUBLISHING & SPLIT SHEET');
  addText('Regardless of the license tier, the following Composition Ownership Splits apply for registration with Performance Rights Organizations (PROs) and Distributors:');
  
  doc.setFillColor(245, 245, 245);
  doc.rect(margin, yPos, pageWidth - (margin * 2), 30, 'F');
  yPos += 5;
  addText(`• PYREX SPINNA (Producer): 50% Writer/Composer Share`, 10, 'bold');
  addText(`• ${licensee.artistName.toUpperCase()} (Songwriter): 50% Writer/Lyricist Share`, 10, 'bold');
  yPos += 5;

  addText('The Artist agrees to register the track with their respective PRO (ASCAP/BMI/PRS) and Distributor (Believe/Sony/DistroKid) accurately reflecting these splits.');

  // Royalties
  addHeading('5. MECHANICAL ROYALTIES');
  addText('The Artist shall retain 100% of the net artist royalties from the sales and streams of the new song, subject to the composition splits mentioned in Section 4.');

  // Signatures
  yPos = doc.internal.pageSize.getHeight() - 40;
  doc.line(margin, yPos, margin + 60, yPos);
  doc.line(pageWidth - margin - 60, yPos, pageWidth - margin, yPos);
  
  doc.setFontSize(8);
  doc.text('Pyrex spinna (Producer)', margin, yPos + 5);
  doc.text(`${licensee.fullName} (Artist)`, pageWidth - margin - 60, yPos + 5);

  // Download
  const fileName = `License_${beat.title.replace(/\s+/g, '_')}_${transactionId}.pdf`;
  doc.save(fileName);
};
